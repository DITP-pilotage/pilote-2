import { createOpenAI } from "@ai-sdk/openai";
import {
  convertToModelMessages,
  generateText,
  type ModelMessage,
  Output,
  stepCountIs,
  streamText as aiStreamText,
  ToolSet,
  UIMessage,
  wrapLanguageModel,
} from "ai";
import type { LanguageModelV4 } from "@ai-sdk/provider";
import { Prisma } from "@prisma/client";
import { devToolsMiddleware } from "@ai-sdk/devtools";
import { z } from "zod";
import { configuration } from "@/config";
import { getPrisma } from "@/server/framework/persistence/PrismaTransaction";
import { clarificationEnTexteMiddleware } from "@/server/albert/infrastructure/clarificationEnTexteMiddleware";
import { choiceClosingMiddleware } from "@/server/albert/infrastructure/choiceClosingMiddleware";
import { commentsTooLargeMiddleware } from "@/server/albert/infrastructure/commentsTooLargeMiddleware";
import { helpAnswerMiddleware } from "@/server/albert/infrastructure/helpAnswerMiddleware";
import { compactPreviousTurns } from "@/server/albert/infrastructure/compactPreviousTurns";
import { renameLegacyPerimetres } from "@/server/albert/infrastructure/legacyPerimetres";
import {
  collectSubagentCalls,
  recordSubagentCall,
  type SubagentCall,
} from "@/server/albert/infrastructure/subagentCalls";
import {
  turnCost,
  type TurnEvent,
} from "@/server/albert/infrastructure/turnCost";

export function withOptionalDevTools(model: LanguageModelV4): LanguageModelV4 {
  if (!configuration().albert.devTools) {
    return model;
  }
  return wrapLanguageModel({ model, middleware: devToolsMiddleware() });
}

type ModelWrapper = (model: LanguageModelV4) => LanguageModelV4;

/**
 * Enveloppe appliquée à TOUS les modèles qu'Albert instancie, sous-agents
 * compris. L'identité en production : seul un harnais externe l'enregistre —
 * les evals y branchent le traçage d'Evalite, sans que ce fichier importe
 * evalite.
 */
let modelWrapper: ModelWrapper = (model) => model;

/**
 * Le rattrapage des clarifications écrites en texte et les étapes rendues
 * sans le modèle (la clôture d'un tour qui attend un choix, la réponse du
 * centre d'aide, le message d'un périmètre de commentaires trop volumineux)
 * passent sous l'enveloppe externe : les evals tracent la
 * sortie corrigée, celle que voit l'utilisateur. Le rattrapage ne s'applique
 * qu'aux appels qui exposent `clarify_with_choices`, les étapes sans modèle
 * qu'après un résultat d'outil qui porte déjà toute la réponse.
 */
function createModel(modelId: string) {
  return modelWrapper(
    wrapLanguageModel({
      model: withOptionalDevTools(Albert.createProvider().chat(modelId)),
      middleware: [
        choiceClosingMiddleware,
        helpAnswerMiddleware,
        commentsTooLargeMiddleware,
        clarificationEnTexteMiddleware,
      ],
    }),
  );
}

export const DEFAULT_MODEL = "openweight-large";

const TEMPERATURE_STREAM_TEXT = 0.2;
const TEMPERATURE_STRUCTURED_OUTPUT = 0;

/**
 * Plafond de tokens écrits par étape de l'agent principal, raisonnement
 * compris (PIL-2078). Un garde-fou, pas une longueur cible : la plus longue
 * réponse observée avec les outils actuels fait 3 168 tokens, et les réponses
 * de 4 000 à 8 000 tokens relevées en octobre (plus de deux minutes
 * d'écriture) venaient d'outils retirés depuis. Une réponse qui l'atteint
 * s'arrête net : la route le signale à l'interface (`truncated`).
 */
const AGENT_MAX_OUTPUT_TOKENS = 6000;

/**
 * Le niveau de raisonnement des sous-agents, transmis à l'API par
 * `reasoning_effort` (PIL-2081). Leurs tâches sont cadrées (remplir un
 * gabarit, choisir dans une liste) : au niveau par défaut, le sous-agent
 * d'encart écrivait 970 tokens dont 650 de raisonnement avant le premier mot
 * affiché. À « low » : 440 à 520 tokens, premier mot trois fois plus tôt, à
 * scores égaux aux evals (94,7 % contre 94,5 % sur les critères qui dépendent
 * d'un sous-agent). L'agent principal, lui, garde son niveau : il lui sert à
 * choisir ses outils (voir `systemPrompt.ts`).
 */
const SUBAGENT_REASONING = "low";

/**
 * Les sous-agents de recherche gardent le niveau par défaut de l'API : à
 * « low », la recherche « Bretagne » rendait la région et ses quatre
 * départements (108 fois sur 108 aux evals) au lieu de la région seule, et
 * l'agent principal interrogeait alors cinq territoires.
 */
export const SEARCH_SUBAGENT_REASONING = "medium";

/**
 * Plafonds de tokens écrits par un sous-agent, raisonnement compris : des
 * garde-fous, loin au-dessus de l'observé (507 tokens au plus pour une sortie
 * structurée, 3 738 pour un tableau de bord, 2 986 pour un encart). Une
 * sortie structurée coupée échoue : le plafond borne l'attente, pas la
 * longueur visée.
 */
const SUBAGENT_MAX_OUTPUT_TOKENS = 2000;
const SUBAGENT_TEXT_MAX_OUTPUT_TOKENS = 6000;

export class Albert {
  static registerModelWrapper(wrapper: ModelWrapper) {
    modelWrapper = wrapper;
  }

  static createProvider() {
    return createOpenAI({
      baseURL: "https://albert.api.etalab.gouv.fr/v1",
      apiKey: configuration().albert.apiKey,
    });
  }

  private static async saveLlmCall({
    id,
    chatId,
    userId,
    event,
    subagentCalls,
    model = DEFAULT_MODEL,
  }: {
    id?: string;
    chatId: string;
    userId: string;
    event: unknown;
    subagentCalls: SubagentCall[];
    model?: string;
  }) {
    // Round-trip JSON pour produire un objet plain : JSON.stringify skippe
    // silencieusement les schémas Zod attachés aux outils, alors que le
    // sérialiseur interne de Prisma plantait sur leur toJSON (addIssue).
    const transcript = JSON.parse(
      JSON.stringify(event),
    ) as Prisma.InputJsonValue;

    // ai v7 a change le sens de `usage` dans onFinish : il porte desormais le CUMUL
    // de toutes les etapes, alors qu'en v6 il portait la DERNIERE etape. Avec
    // `stopWhen: stepCountIs(50)` et 11 outils, le multi-etapes est la norme ici :
    // conserver `event.usage` changerait silencieusement le sens des colonnes
    // llm_calls.input_tokens / output_tokens et rendrait l'historique incomparable.
    // On lit donc explicitement la derniere etape, comme avant. Le cumul reste
    // disponible via `event.usage` si l'equipe decide un jour de basculer.
    //
    // Une étape rendue sans le modèle (`modelFreeStep`) n'a pas d'usage : la
    // dernière étape est alors celle qui la précède.
    type Step = {
      usage?: { inputTokens?: number; outputTokens?: number };
      providerMetadata?: { pilote?: { closedWithoutModel?: boolean } };
    };
    const évènement = event as {
      steps?: Step[];
      finalStep?: Step;
      usage?: { inputTokens?: number; outputTokens?: number };
    };
    const lastModelStep =
      évènement?.steps?.findLast(
        (step) => !step.providerMetadata?.pilote?.closedWithoutModel,
      ) ?? évènement?.finalStep;
    const usage = lastModelStep?.usage ?? évènement?.usage;

    // `getPrisma()` et non le client global : sans ça, l'écriture sort de la
    // transaction ambiante quand il y en a une. En production il n'y en a pas,
    // le comportement est donc inchangé.
    await getPrisma().llm_calls.create({
      data: {
        id,
        chat_id: chatId,
        model,
        transcript,
        input_tokens: usage?.inputTokens ?? 0,
        output_tokens: usage?.outputTokens ?? 0,
        // Le coût réel du tour, à côté des colonnes de la dernière étape
        // (PIL-2084).
        ...turnCost({ event: event as TurnEvent }),
        subagent_calls: subagentCalls,
        utilisateur_id: userId,
      },
    });
  }

  static async generateStructuredOutput<T extends z.ZodType>({
    systemPrompt,
    prompt,
    schema,
    toolName,
    reasoning = SUBAGENT_REASONING,
    maxOutputTokens = SUBAGENT_MAX_OUTPUT_TOKENS,
    abortSignal,
  }: {
    systemPrompt: string;
    prompt: string;
    schema: T;
    /** L'outil qui lance le sous-agent : son appel est enregistré avec le tour. */
    toolName: string;
    reasoning?: "low" | "medium";
    maxOutputTokens?: number;
    abortSignal?: AbortSignal;
  }): Promise<z.infer<T>> {
    const start = performance.now();
    const result = await generateText({
      model: createModel(DEFAULT_MODEL),
      system: systemPrompt,
      prompt,
      // `Output.object` infere son type depuis le schema ; quand celui-ci est un
      // parametre generique, l'inference retombe sur `unknown`. On declare donc la
      // sortie attendue explicitement.
      output: Output.object<z.infer<T>>({ schema }),
      temperature: TEMPERATURE_STRUCTURED_OUTPUT,
      reasoning,
      maxOutputTokens,
      abortSignal,
    });
    recordSubagentCall({
      tool: toolName,
      duration_ms: Math.round(performance.now() - start),
      input_tokens: result.usage.inputTokens ?? 0,
      output_tokens: result.usage.outputTokens ?? 0,
    });
    return result.output;
  }

  /**
   * Le texte d'un sous-agent, au fil de sa rédaction : pour un outil qui le
   * renvoie en résultats intermédiaires. Sans outils ni persistance.
   *
   * `textStream` avale les erreurs de l'API et les interruptions : le texte
   * finirait tronqué sans que l'outil le sache. On lit donc le flux complet et
   * on lève l'erreur, pour que la part d'outil passe en erreur.
   */
  static async *streamSubagentText({
    systemPrompt,
    prompt,
    toolName,
    abortSignal,
  }: {
    systemPrompt: string;
    prompt: string;
    /** L'outil qui lance le sous-agent : son appel est enregistré avec le tour. */
    toolName: string;
    abortSignal?: AbortSignal;
  }): AsyncGenerator<string> {
    const start = performance.now();
    const result = aiStreamText({
      model: createModel(DEFAULT_MODEL),
      system: systemPrompt,
      prompt,
      temperature: TEMPERATURE_STREAM_TEXT,
      reasoning: SUBAGENT_REASONING,
      maxOutputTokens: SUBAGENT_TEXT_MAX_OUTPUT_TOKENS,
      abortSignal,
    });
    for await (const part of result.fullStream) {
      if (part.type === "text-delta") yield part.text;
      if (part.type === "finish") {
        recordSubagentCall({
          tool: toolName,
          duration_ms: Math.round(performance.now() - start),
          input_tokens: part.totalUsage.inputTokens ?? 0,
          output_tokens: part.totalUsage.outputTokens ?? 0,
        });
      }
      if (part.type === "error") throw part.error;
      if (part.type === "abort") {
        throw new Error("La rédaction du sous-agent a été interrompue");
      }
    }
  }

  /**
   * Pendant non streamé de `streamText` : mêmes modèle, température et
   * `stopWhen`, même écriture dans `llm_calls`. Renvoie le résultat complet,
   * `steps` compris — ce que le flux ne permet pas d'inspecter.
   *
   * `generateText` de `ai` n'expose pas de `onFinish`, la persistance se fait
   * donc après l'attente. `finalStep.usage` porte la même sémantique que dans
   * l'évènement de `streamText`.
   *
   * `history` : les messages des tours précédents, pour rejouer une
   * conversation (les evals en plusieurs tours). Leurs résultats d'outils
   * volumineux sont abrégés, comme dans `streamText`.
   */
  static async generateText({
    chatId,
    prompt,
    history = [],
    systemPrompt,
    userId,
    tools,
    model = DEFAULT_MODEL,
  }: {
    chatId: string;
    prompt: string;
    history?: ModelMessage[];
    systemPrompt: string;
    userId: string;
    tools?: ToolSet;
    model?: string;
  }) {
    const { result, subagentCalls } = await collectSubagentCalls(
      async (calls) => ({
        result: await generateText({
          model: createModel(model),
          system: systemPrompt,
          messages: compactPreviousTurns({
            messages: renameLegacyPerimetres({
              messages: [...history, { role: "user", content: prompt }],
            }),
          }),
          tools,
          stopWhen: stepCountIs(50),
          temperature: TEMPERATURE_STREAM_TEXT,
          maxOutputTokens: AGENT_MAX_OUTPUT_TOKENS,
        }),
        subagentCalls: calls,
      }),
    );

    await Albert.saveLlmCall({
      chatId,
      userId,
      event: result,
      subagentCalls,
      model,
    });

    return result;
  }

  static async streamText({
    llmCallId,
    chatId,
    messages,
    systemPrompt,
    userId,
    tools,
    model = DEFAULT_MODEL,
  }: {
    llmCallId?: string;
    chatId: string;
    messages: UIMessage[];
    systemPrompt: string;
    userId: string;
    tools?: ToolSet;
    model?: string;
  }) {
    // Les outils appliquent leur `toModelOutput` aux résultats de l'historique.
    const modelMessages = await convertToModelMessages(messages, { tools });

    return collectSubagentCalls((subagentCalls) =>
      aiStreamText({
        model: createModel(model),
        system: systemPrompt,
        messages: compactPreviousTurns({
          messages: renameLegacyPerimetres({ messages: modelMessages }),
        }),
        tools,
        stopWhen: stepCountIs(50),
        temperature: TEMPERATURE_STREAM_TEXT,
        maxOutputTokens: AGENT_MAX_OUTPUT_TOKENS,
        onFinish: (event) =>
          Albert.saveLlmCall({
            id: llmCallId,
            chatId,
            userId,
            event,
            subagentCalls,
            model,
          }),
      }),
    );
  }
}
