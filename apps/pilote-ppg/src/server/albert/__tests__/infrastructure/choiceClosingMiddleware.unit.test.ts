import {
  clarificationResponsables,
  personnesVersModele,
} from "@/server/albert/tools/sortiePersonnes";
import { describe, expect, test } from "vitest";
import {
  generateText,
  simulateReadableStream,
  stepCountIs,
  streamText,
  tool,
  wrapLanguageModel,
  type ToolSet,
} from "ai";
import { MockLanguageModelV4 } from "ai/test";
import type {
  LanguageModelV4Content,
  LanguageModelV4StreamPart,
} from "@ai-sdk/provider";
import { z } from "zod";
import { choiceClosingMiddleware } from "@/server/albert/infrastructure/choiceClosingMiddleware";
import { clarifyWithChoicesTool } from "@/server/albert/tools/clarifyWithChoices";
import {
  indicateursACompleterVersModele,
  type GetIndicateursACompleterOutput,
} from "@/server/albert/tools/sortieIndicateursACompleter";

const CLARIFICATION = {
  question: "Quel chantier souhaitez-vous cartographier ?",
  choices: [
    {
      label: "La carte du taux d'avancement du CH-001 par région",
      value: "CH-001",
    },
    {
      label: "La carte du taux d'avancement du CH-002 par région",
      value: "CH-002",
    },
  ],
};

const USAGE = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

const indicateursACompleterTool = ({
  output,
}: {
  output: GetIndicateursACompleterOutput;
}) =>
  tool({
    description: "Les valeurs à compléter",
    inputSchema: z.object({}),
    execute: async () => output,
    toModelOutput: indicateursACompleterVersModele,
  });

const AGENT_TOOLS: ToolSet = {
  clarify_with_choices: clarifyWithChoicesTool,
  get_indicateurs_a_completer: indicateursACompleterTool({
    output: { clarification: CLARIFICATION },
  }),
  get_chantiers: tool({
    description: "Les chantiers",
    inputSchema: z.object({}),
    execute: async () => ({ chantiers: [] }),
  }),
};

const toolCall = ({
  toolName,
  input = {},
}: {
  toolName: string;
  input?: object;
}): LanguageModelV4Content => ({
  type: "tool-call",
  toolCallId: `appel-${toolName}`,
  toolName,
  input: JSON.stringify(input),
});

/**
 * Un modèle qui appelle les outils demandés à sa première étape, puis écrit
 * « Réponse du modèle. » : le nombre d'appels reçus dit si la clôture l'a
 * court-circuité.
 */
const modelCalling = (toolCalls: LanguageModelV4Content[]) => {
  const content = (step: number): LanguageModelV4Content[] =>
    step === 0 ? toolCalls : [{ type: "text", text: "Réponse du modèle." }];
  const finishReason = (step: number) => ({
    unified: step === 0 ? ("tool-calls" as const) : ("stop" as const),
    raw: undefined,
  });

  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      const step = model.doGenerateCalls.length - 1;
      return {
        content: content(step),
        finishReason: finishReason(step),
        usage: USAGE,
        warnings: [],
      };
    },
    doStream: async () => {
      const step = model.doStreamCalls.length - 1;
      return {
        stream: simulateReadableStream<LanguageModelV4StreamPart>({
          chunks: [
            { type: "stream-start", warnings: [] },
            ...content(step).flatMap((part): LanguageModelV4StreamPart[] =>
              part.type === "text"
                ? [
                    { type: "text-start", id: "texte-1" },
                    { type: "text-delta", id: "texte-1", delta: part.text },
                    { type: "text-end", id: "texte-1" },
                  ]
                : part.type === "tool-call"
                  ? [part]
                  : [],
            ),
            {
              type: "finish",
              finishReason: finishReason(step),
              usage: USAGE,
            },
          ],
        }),
      };
    },
  });
  return model;
};

const generate = async ({
  toolCalls,
  tools = AGENT_TOOLS,
}: {
  toolCalls: LanguageModelV4Content[];
  tools?: ToolSet;
}) => {
  const model = modelCalling(toolCalls);
  const result = await generateText({
    model: wrapLanguageModel({
      model,
      middleware: choiceClosingMiddleware,
    }),
    prompt: "Je veux la cartographie du taux d'avancement par région",
    tools,
    stopWhen: stepCountIs(5),
  });
  return {
    text: result.text,
    steps: result.steps.length,
    modelCalls: model.doGenerateCalls.length,
  };
};

describe("choiceClosingMiddleware", () => {
  test("après clarify_with_choices, rend la phrase de clôture sans rappeler le modèle", async () => {
    // When
    const result = await generate({
      toolCalls: [
        toolCall({ toolName: "clarify_with_choices", input: CLARIFICATION }),
      ],
    });

    // Then
    expect(result).toEqual({
      text: "Choisissez une option pour continuer.",
      steps: 2,
      modelCalls: 1,
    });
  });

  test("après une demande de précision de get_indicateurs_a_completer, ne rappelle pas le modèle", async () => {
    // When
    const result = await generate({
      toolCalls: [toolCall({ toolName: "get_indicateurs_a_completer" })],
    });

    // Then
    expect(result).toEqual({
      text: "Choisissez une option pour continuer.",
      steps: 2,
      modelCalls: 1,
    });
  });

  test("après une demande de précision de get_personnes, ne rappelle pas le modèle", async () => {
    // When
    const result = await generate({
      toolCalls: [toolCall({ toolName: "get_personnes" })],
      tools: {
        ...AGENT_TOOLS,
        get_personnes: tool({
          description: "Les responsables",
          inputSchema: z.object({}),
          execute: async () =>
            clarificationResponsables({
              chantierIds: ["CH-005"],
              perimetre: undefined,
              territoires: [],
            }),
          toModelOutput: personnesVersModele,
        }),
      },
    });

    // Then
    expect(result).toEqual({
      text: "Choisissez une option pour continuer.",
      steps: 2,
      modelCalls: 1,
    });
  });

  test("laisse le modèle répondre quand get_indicateurs_a_completer rend des données", async () => {
    // When
    const result = await generate({
      toolCalls: [toolCall({ toolName: "get_indicateurs_a_completer" })],
      tools: {
        ...AGENT_TOOLS,
        get_indicateurs_a_completer: indicateursACompleterTool({
          output: { acces_refuse: true },
        }),
      },
    });

    // Then
    expect(result).toEqual({
      text: "Réponse du modèle.",
      steps: 2,
      modelCalls: 2,
    });
  });

  test("laisse le modèle répondre quand des données accompagnent la clarification", async () => {
    // When
    const result = await generate({
      toolCalls: [
        toolCall({ toolName: "clarify_with_choices", input: CLARIFICATION }),
        toolCall({ toolName: "get_chantiers" }),
      ],
    });

    // Then
    expect(result.modelCalls).toEqual(2);
  });

  test("clôt aussi le tour en flux", async () => {
    // Given
    const model = modelCalling([
      toolCall({ toolName: "clarify_with_choices", input: CLARIFICATION }),
    ]);

    // When
    const result = streamText({
      model: wrapLanguageModel({
        model,
        middleware: choiceClosingMiddleware,
      }),
      prompt: "Je veux la cartographie du taux d'avancement par région",
      tools: AGENT_TOOLS,
      stopWhen: stepCountIs(5),
    });
    await result.consumeStream();

    // Then
    expect({
      text: await result.text,
      modelCalls: model.doStreamCalls.length,
    }).toEqual({
      text: "Choisissez une option pour continuer.",
      modelCalls: 1,
    });
  });
});
