import type {
  LanguageModelV4,
  LanguageModelV4Prompt,
  LanguageModelV4StreamPart,
  LanguageModelV4Usage,
} from "@ai-sdk/provider";
import { wrapLanguageModel } from "ai";
import { reportTraceLocalStorage } from "evalite/traces";

type TracedToolCall = { toolName: string; input: string };

type Report = NonNullable<ReturnType<typeof reportTraceLocalStorage.getStore>>;

function reportCall({
  report,
  prompt,
  text,
  toolCalls,
  usage,
  start,
  end,
  timeToFirstTextMs,
}: {
  report: Report;
  prompt: LanguageModelV4Prompt;
  text: string;
  toolCalls: TracedToolCall[];
  usage: LanguageModelV4Usage | undefined;
  start: number;
  end: number;
  timeToFirstTextMs?: number;
}) {
  const inputTokens = usage?.inputTokens.total ?? 0;
  const outputTokens = usage?.outputTokens.total ?? 0;

  report({
    input: prompt,
    output: {
      text,
      toolCalls,
      ...(timeToFirstTextMs !== undefined && { timeToFirstTextMs }),
    },
    usage: {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
    },
    start,
    end,
  });
}

/**
 * Remonte chaque appel LLM en trace dans l'UI d'Evalite : prompt envoyé,
 * texte et tool calls rendus, tokens, durée. Les appels en flux (les
 * sous-agents qui rédigent un encart) sont tracés à la fin du flux, avec le
 * délai avant le premier texte : sans eux, la moitié du temps d'une synthèse
 * échappait à la mesure (PIL-2081).
 *
 * Écrit à la main plutôt qu'en réutilisant `wrapAISDKModel` d'Evalite : en
 * 1.0.0-beta.16, ce dernier lit et écrit le cache dès qu'un contexte de cache
 * existe — et le runner en installe un à chaque `task`, que `cache: false` et
 * `caching: false` soient passés ou non. Mesuré : des tours d'agent en 30 ms, à
 * 0 token, les essais d'un même cas identiques. Le score ne mesurait plus le
 * modèle mais le rejeu du cache.
 *
 * Hors d'une `task` — dans les scorers juges, par exemple — il n'y a pas de
 * collecteur de traces et l'appel passe sans rien rapporter.
 */
export function traceModel(model: LanguageModelV4): LanguageModelV4 {
  return wrapLanguageModel({
    model,
    middleware: {
      specificationVersion: "v4",
      wrapGenerate: async ({ doGenerate, params }) => {
        const start = performance.now();
        const result = await doGenerate();
        const end = performance.now();

        const report = reportTraceLocalStorage.getStore();
        if (!report) return result;

        reportCall({
          report,
          prompt: params.prompt,
          text: result.content
            .filter((part) => part.type === "text")
            .map((part) => part.text)
            .join(""),
          toolCalls: result.content
            .filter((part) => part.type === "tool-call")
            .map((part) => ({ toolName: part.toolName, input: part.input })),
          usage: result.usage,
          start,
          end,
        });

        return result;
      },

      wrapStream: async ({ doStream, params }) => {
        // Lu avant le flux : ses rappels ne s'exécutent plus dans le contexte
        // asynchrone de la `task`.
        const report = reportTraceLocalStorage.getStore();
        const start = performance.now();
        const result = await doStream();
        if (!report) return result;

        let text = "";
        let timeToFirstTextMs: number | undefined;
        const toolCalls: TracedToolCall[] = [];

        return {
          ...result,
          stream: result.stream.pipeThrough(
            new TransformStream<
              LanguageModelV4StreamPart,
              LanguageModelV4StreamPart
            >({
              transform(part, controller) {
                if (part.type === "text-delta") {
                  timeToFirstTextMs ??= performance.now() - start;
                  text += part.delta;
                }
                if (part.type === "tool-call") {
                  toolCalls.push({
                    toolName: part.toolName,
                    input: part.input,
                  });
                }
                if (part.type === "finish") {
                  reportCall({
                    report,
                    prompt: params.prompt,
                    text,
                    toolCalls,
                    usage: part.usage,
                    start,
                    end: performance.now(),
                    timeToFirstTextMs,
                  });
                }
                controller.enqueue(part);
              },
            }),
          ),
        };
      },
    },
  });
}
