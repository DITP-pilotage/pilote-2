import { describe, expect, test } from "vitest";
import {
  generateText,
  stepCountIs,
  tool,
  wrapLanguageModel,
  type ToolSet,
} from "ai";
import { MockLanguageModelV4 } from "ai/test";
import type { LanguageModelV4Content } from "@ai-sdk/provider";
import { z } from "zod";
import { commentsOverviewMiddleware } from "@/server/albert/infrastructure/commentsOverviewMiddleware";

const USAGE = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

const OVERVIEW = {
  message: "Le volume de commentaires dépasse la limite.",
  consigne: "Écris le texte de `message` tel quel.",
  chantier_nom: "Accélérer la rénovation énergétique",
  vue_d_ensemble: { totaux: { territoires: 101 } },
  types_non_accessibles: [],
  types_consultes: ["Synthèse des résultats"],
};

const DETAIL = {
  chantier_nom: "Accélérer la rénovation énergétique",
  resultats: [],
  types_non_accessibles: [],
  types_consultes: ["Synthèse des résultats"],
};

const tools = ({ commentaires }: { commentaires: object }): ToolSet => ({
  get_chantier_commentaires: tool({
    description: "Les commentaires",
    inputSchema: z.object({}),
    execute: async () => commentaires,
  }),
  search_chantiers: tool({
    description: "La recherche de chantiers",
    inputSchema: z.object({}),
    execute: async () => ({ chantiers: [] }),
  }),
  get_chantiers: tool({
    description: "Les chantiers",
    inputSchema: z.object({}),
    execute: async () => ({ chantiers: [] }),
  }),
});

const toolCall = (toolName: string): LanguageModelV4Content => ({
  type: "tool-call",
  toolCallId: `appel-${toolName}`,
  toolName,
  input: "{}",
});

/**
 * Un modèle qui joue une étape par entrée de `steps`, puis écrit « Réponse
 * du modèle. » : le nombre d'appels reçus dit si sa dernière étape a été
 * court-circuitée.
 */
const generate = async ({
  steps,
  commentaires = OVERVIEW,
}: {
  steps: LanguageModelV4Content[][];
  commentaires?: object;
}) => {
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      const content = steps[model.doGenerateCalls.length - 1];
      return {
        content: content ?? [{ type: "text", text: "Réponse du modèle." }],
        finishReason: {
          unified: content ? ("tool-calls" as const) : ("stop" as const),
          raw: undefined,
        },
        usage: USAGE,
        warnings: [],
      };
    },
  });
  const result = await generateText({
    model: wrapLanguageModel({ model, middleware: commentsOverviewMiddleware }),
    prompt:
      "Quels sont les commentaires du CH-084 dans tous les départements ?",
    tools: tools({ commentaires }),
    stopWhen: stepCountIs(5),
  });
  return { text: result.text, modelCalls: model.doGenerateCalls.length };
};

describe("commentsOverviewMiddleware", () => {
  test("rend le message d'un périmètre trop volumineux tel quel, sans rappeler le modèle", async () => {
    // When
    const result = await generate({
      steps: [[toolCall("get_chantier_commentaires")]],
    });

    // Then
    expect(result).toEqual({
      text: "Le volume de commentaires dépasse la limite.",
      modelCalls: 1,
    });
  });

  test("rend le message quand le tour a d'abord cherché le chantier", async () => {
    // When
    const result = await generate({
      steps: [
        [toolCall("search_chantiers")],
        [toolCall("get_chantier_commentaires")],
      ],
    });

    // Then
    expect(result).toEqual({
      text: "Le volume de commentaires dépasse la limite.",
      modelCalls: 2,
    });
  });

  test("laisse le modèle répondre quand l'outil rend les textes des commentaires", async () => {
    // When
    const result = await generate({
      steps: [[toolCall("get_chantier_commentaires")]],
      commentaires: DETAIL,
    });

    // Then
    expect(result).toEqual({ text: "Réponse du modèle.", modelCalls: 2 });
  });

  test("laisse le modèle répondre quand le tour lit aussi d'autres données", async () => {
    // When
    const sameStep = await generate({
      steps: [
        [toolCall("get_chantier_commentaires"), toolCall("get_chantiers")],
      ],
    });
    const successiveSteps = await generate({
      steps: [
        [toolCall("get_chantiers")],
        [toolCall("get_chantier_commentaires")],
      ],
    });

    // Then
    expect([sameStep, successiveSteps]).toEqual([
      { text: "Réponse du modèle.", modelCalls: 2 },
      { text: "Réponse du modèle.", modelCalls: 3 },
    ]);
  });
});
