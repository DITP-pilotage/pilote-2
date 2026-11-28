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
import { helpAnswerMiddleware } from "@/server/albert/infrastructure/helpAnswerMiddleware";
import type { ConsulterCentreAideOutput } from "@/server/albert/tools/consulterCentreAide";

const USAGE = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

const FOUND: ConsulterCentreAideOutput = {
  trouve: true,
  reponse: "TA = (VA − VI) / (VC − VI)",
  sources: [
    {
      id: "taux",
      titre: "Le taux d'avancement",
      chemin: ["Notions clés"],
      url: "/centre-aide-pilote?article=taux",
    },
  ],
};

const NOT_FOUND: ConsulterCentreAideOutput = {
  trouve: false,
  reponse: "",
  sources: [],
};

const tools = ({ help }: { help: ConsulterCentreAideOutput }): ToolSet => ({
  consulter_centre_aide: tool({
    description: "Le centre d'aide",
    inputSchema: z.object({ question: z.string() }),
    execute: async () => help,
  }),
  get_indicateurs: tool({
    description: "Les indicateurs",
    inputSchema: z.object({}),
    execute: async () => ({ indicateurs: [] }),
  }),
});

const toolCall = (toolName: string): LanguageModelV4Content => ({
  type: "tool-call",
  toolCallId: `appel-${toolName}`,
  toolName,
  input: JSON.stringify(
    toolName === "consulter_centre_aide"
      ? { question: "comment est calculé le taux d'avancement" }
      : {},
  ),
});

/**
 * Un modèle qui joue une étape par entrée de `steps`, puis écrit « Réponse
 * du modèle. » : le nombre d'appels reçus dit si sa dernière étape a été
 * court-circuitée.
 */
const generate = async ({
  steps,
  help = FOUND,
}: {
  steps: LanguageModelV4Content[][];
  help?: ConsulterCentreAideOutput;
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
    model: wrapLanguageModel({ model, middleware: helpAnswerMiddleware }),
    prompt: "Comment est calculé le taux d'avancement ?",
    tools: tools({ help }),
    stopWhen: stepCountIs(5),
  });
  return { text: result.text, modelCalls: model.doGenerateCalls.length };
};

describe("helpAnswerMiddleware", () => {
  test("rend la réponse du centre d'aide telle quelle, sans rappeler le modèle", async () => {
    // When
    const result = await generate({
      steps: [[toolCall("consulter_centre_aide")]],
    });

    // Then
    expect(result).toEqual({
      text: "TA = (VA − VI) / (VC − VI)",
      modelCalls: 1,
    });
  });

  test("laisse le modèle répondre quand le centre d'aide ne trouve pas", async () => {
    // When
    const result = await generate({
      steps: [[toolCall("consulter_centre_aide")]],
      help: NOT_FOUND,
    });

    // Then
    expect(result).toEqual({ text: "Réponse du modèle.", modelCalls: 2 });
  });

  test("laisse le modèle répondre quand le tour lit aussi des données", async () => {
    // When
    const sameStep = await generate({
      steps: [[toolCall("consulter_centre_aide"), toolCall("get_indicateurs")]],
    });
    const successiveSteps = await generate({
      steps: [
        [toolCall("get_indicateurs")],
        [toolCall("consulter_centre_aide")],
      ],
    });

    // Then
    expect([sameStep, successiveSteps]).toEqual([
      { text: "Réponse du modèle.", modelCalls: 2 },
      { text: "Réponse du modèle.", modelCalls: 3 },
    ]);
  });
});
