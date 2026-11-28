import { generateId } from "ai";
import type {
  LanguageModelV4CallOptions,
  LanguageModelV4GenerateResult,
  LanguageModelV4Middleware,
  LanguageModelV4StreamPart,
  LanguageModelV4Usage,
} from "@ai-sdk/provider";
import { isPrecisionRequest } from "@/server/albert/tools/sortieIndicateursACompleter";

export const CHOICE_CLOSING_SENTENCE = "Choisissez une option pour continuer.";

const CLARIFY_WITH_CHOICES = "clarify_with_choices";
const GET_INDICATEURS_A_COMPLETER = "get_indicateurs_a_completer";

const NO_USAGE: LanguageModelV4Usage = {
  inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 0, text: 0, reasoning: 0 },
};

// Visible dans le transcript de `llm_calls` : l'étape n'a pas appelé le modèle.
const PROVIDER_METADATA = { pilote: { closedWithoutModel: true } };

/**
 * Clôt le tour sans appeler le modèle quand l'étape précédente n'a fait
 * qu'afficher des choix (PIL-2079).
 *
 * Après `clarify_with_choices`, ou une demande de précision de
 * `get_indicateurs_a_completer`, il n'y a rien à lire : l'utilisateur doit
 * choisir. Le modèle repartait pourtant pour une étape, 160 tokens écrits en
 * médiane. Sur 66 tours d'eval (2026-11-28), elle rendait la phrase de
 * clôture 54 fois, un autre texte 8 fois, et rappelait un outil de choix 4
 * fois. Le middleware rend la phrase à sa place : la conversation garde la
 * même forme, sans l'attente ni les écarts.
 */
export const choiceClosingMiddleware: LanguageModelV4Middleware = {
  specificationVersion: "v4",

  wrapGenerate: async ({ doGenerate, params }) =>
    awaitsChoice({ params }) ? closingResult() : doGenerate(),

  wrapStream: async ({ doStream, params }) =>
    awaitsChoice({ params }) ? { stream: closingStream() } : doStream(),
};

/** Le dernier message du prompt ne porte que des choix affichés. */
function awaitsChoice({
  params,
}: {
  params: LanguageModelV4CallOptions;
}): boolean {
  const lastMessage = params.prompt.at(-1);
  if (lastMessage?.role !== "tool") return false;

  const toolResults = lastMessage.content.filter(
    (part) => part.type === "tool-result",
  );
  return (
    toolResults.length > 0 &&
    toolResults.length === lastMessage.content.length &&
    toolResults.every(
      ({ toolName, output }) =>
        output.type === "json" &&
        (toolName === CLARIFY_WITH_CHOICES ||
          (toolName === GET_INDICATEURS_A_COMPLETER &&
            isPrecisionRequest({ value: output.value }))),
    )
  );
}

function closingResult(): LanguageModelV4GenerateResult {
  return {
    content: [{ type: "text", text: CHOICE_CLOSING_SENTENCE }],
    finishReason: { unified: "stop", raw: undefined },
    usage: NO_USAGE,
    providerMetadata: PROVIDER_METADATA,
    warnings: [],
  };
}

function closingStream(): ReadableStream<LanguageModelV4StreamPart> {
  const id = generateId();
  const parts: LanguageModelV4StreamPart[] = [
    { type: "stream-start", warnings: [] },
    { type: "text-start", id },
    { type: "text-delta", id, delta: CHOICE_CLOSING_SENTENCE },
    { type: "text-end", id },
    {
      type: "finish",
      finishReason: { unified: "stop", raw: undefined },
      usage: NO_USAGE,
      providerMetadata: PROVIDER_METADATA,
    },
  ];
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
}
