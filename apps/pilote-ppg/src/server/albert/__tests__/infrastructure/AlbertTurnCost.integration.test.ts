import { randomUUID } from "node:crypto";
import { simulateReadableStream, tool, type ToolSet, type UIMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import type {
  LanguageModelV4CallOptions,
  LanguageModelV4Content,
  LanguageModelV4StreamPart,
} from "@ai-sdk/provider";
import { z } from "zod";
import { Albert } from "@/server/albert/Albert";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";

const SUBAGENT_PROMPT = "Tu es un sous-agent.";

const usage = ({ input, output }: { input: number; output: number }) => ({
  inputTokens: {
    total: input,
    noCache: input,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: output, text: output, reasoning: undefined },
});

const SUBAGENT_USAGE = usage({ input: 70, output: 7 });

const isSubagentCall = (options: LanguageModelV4CallOptions) =>
  JSON.stringify(options.prompt[0]).includes(SUBAGENT_PROMPT);

const toolCall = (toolName: string, id: string): LanguageModelV4Content => ({
  type: "tool-call",
  toolCallId: id,
  toolName,
  input: "{}",
});

/** Les étapes de l'agent principal : deux appels d'outil, puis la réponse. */
const AGENT_STEPS = [
  {
    content: [toolCall("recherche", "appel-1")],
    usage: usage({ input: 100, output: 10 }),
  },
  {
    content: [toolCall("redaction", "appel-2")],
    usage: usage({ input: 200, output: 20 }),
  },
  {
    content: [{ type: "text" as const, text: "Voici la réponse." }],
    usage: usage({ input: 300, output: 30 }),
  },
];

const streamParts = (
  content: LanguageModelV4Content[],
  stepUsage: ReturnType<typeof usage>,
): LanguageModelV4StreamPart[] => [
  { type: "stream-start", warnings: [] },
  ...content.flatMap((part): LanguageModelV4StreamPart[] =>
    part.type === "text"
      ? [
          { type: "text-start", id: "texte" },
          { type: "text-delta", id: "texte", delta: part.text },
          { type: "text-end", id: "texte" },
        ]
      : part.type === "tool-call"
        ? [part]
        : [],
  ),
  {
    type: "finish",
    finishReason: {
      unified: content.some((part) => part.type === "tool-call")
        ? "tool-calls"
        : "stop",
      raw: undefined,
    },
    usage: stepUsage,
  },
];

/**
 * Un seul modèle joue l'agent principal et ses sous-agents, comme en
 * production : il reconnaît un sous-agent à son prompt système.
 */
const scriptedModel = () => {
  let agentStep = 0;
  const next = (options: LanguageModelV4CallOptions) => {
    if (isSubagentCall(options)) {
      return {
        content: [{ type: "text" as const, text: '{"codes":[]}' }],
        usage: SUBAGENT_USAGE,
      };
    }
    const step = AGENT_STEPS[agentStep];
    agentStep += 1;
    if (!step) throw new Error("L'agent a joué plus d'étapes que prévu");
    return step;
  };

  return new MockLanguageModelV4({
    doGenerate: async (options) => {
      const step = next(options);
      return {
        content: step.content,
        finishReason: {
          unified: step.content.some((part) => part.type === "tool-call")
            ? ("tool-calls" as const)
            : ("stop" as const),
          raw: undefined,
        },
        usage: step.usage,
        warnings: [],
      };
    },
    doStream: async (options) => {
      const step = next(options);
      return {
        stream: simulateReadableStream({
          chunks: streamParts(step.content, step.usage),
        }),
      };
    },
  });
};

/** Un outil à sortie structurée et un outil qui rédige au fil de l'eau. */
const tools: ToolSet = {
  recherche: tool({
    description: "Recherche",
    inputSchema: z.object({}),
    execute: async () =>
      Albert.generateStructuredOutput({
        toolName: "recherche",
        systemPrompt: SUBAGENT_PROMPT,
        prompt: "Bretagne",
        schema: z.object({ codes: z.array(z.string()) }),
      }),
  }),
  redaction: tool({
    description: "Rédaction",
    inputSchema: z.object({}),
    async *execute() {
      let texte = "";
      for await (const morceau of Albert.streamSubagentText({
        toolName: "redaction",
        systemPrompt: SUBAGENT_PROMPT,
        prompt: "{}",
      })) {
        texte += morceau;
        yield { texte };
      }
    },
  }),
};

const EXPECTED_COST = {
  // Les colonnes d'origine gardent leur sens : la dernière étape
  input_tokens: 300,
  output_tokens: 30,
  total_input_tokens: 600,
  total_output_tokens: 60,
  step_count: 3,
  duration_ms: expect.any(Number),
  model_response_ms: expect.any(Number),
  subagent_calls: [
    {
      tool: "recherche",
      duration_ms: expect.any(Number),
      input_tokens: 70,
      output_tokens: 7,
    },
    {
      tool: "redaction",
      duration_ms: expect.any(Number),
      input_tokens: 70,
      output_tokens: 7,
    },
  ],
};

describe("coût d'un tour enregistré dans llm_calls", () => {
  afterEach(() => {
    Albert.registerModelWrapper((model) => model);
  });

  it(
    "generateText enregistre les tokens cumulés, le nombre d'étapes et les appels de sous-agents",
    createIntegrationTest(async (tx) => {
      // Given
      Albert.registerModelWrapper(() => scriptedModel());
      const utilisateur = await fixtures.utilisateur({});
      const chatId = randomUUID();

      // When
      await Albert.generateText({
        chatId,
        prompt: "Fais-moi la synthèse de la Bretagne",
        systemPrompt: "Tu es Albert.",
        userId: utilisateur.id,
        tools,
      });

      // Then
      const ligne = await tx.llm_calls.findFirst({
        where: { chat_id: chatId },
      });
      expect(ligne).toEqual(
        expect.objectContaining({
          ...EXPECTED_COST,
          time_to_first_output_ms: null,
        }),
      );
    }),
  );

  it(
    "streamText enregistre le même coût, avec le délai avant la première sortie",
    createIntegrationTest(async (tx) => {
      // Given
      Albert.registerModelWrapper(() => scriptedModel());
      const utilisateur = await fixtures.utilisateur({});
      const chatId = randomUUID();
      const messages: UIMessage[] = [
        {
          id: "message-1",
          role: "user",
          parts: [
            { type: "text", text: "Fais-moi la synthèse de la Bretagne" },
          ],
        },
      ];

      // When
      const result = await Albert.streamText({
        chatId,
        messages,
        systemPrompt: "Tu es Albert.",
        userId: utilisateur.id,
        tools,
      });
      await result.consumeStream();

      // Then
      const ligne = await tx.llm_calls.findFirst({
        where: { chat_id: chatId },
      });
      expect(ligne).toEqual(
        expect.objectContaining({
          ...EXPECTED_COST,
          time_to_first_output_ms: expect.any(Number),
        }),
      );
    }),
  );
});
