import { generateId } from "ai";
import type {
  LanguageModelV4GenerateResult,
  LanguageModelV4StreamPart,
  LanguageModelV4Usage,
} from "@ai-sdk/provider";

/**
 * Une étape rendue sans appeler le modèle : son texte est déjà connu. Les
 * middlewares qui court-circuitent le modèle la construisent ici, en
 * génération comme en flux.
 */

const NO_USAGE: LanguageModelV4Usage = {
  inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 0, text: 0, reasoning: 0 },
};

// Visible dans le transcript de `llm_calls` : l'étape n'a pas appelé le modèle.
const PROVIDER_METADATA = { pilote: { closedWithoutModel: true } };

export function modelFreeResult({
  text,
}: {
  text: string;
}): LanguageModelV4GenerateResult {
  return {
    content: [{ type: "text", text }],
    finishReason: { unified: "stop", raw: undefined },
    usage: NO_USAGE,
    providerMetadata: PROVIDER_METADATA,
    warnings: [],
  };
}

export function modelFreeStream({
  text,
}: {
  text: string;
}): ReadableStream<LanguageModelV4StreamPart> {
  const id = generateId();
  const parts: LanguageModelV4StreamPart[] = [
    { type: "stream-start", warnings: [] },
    { type: "text-start", id },
    { type: "text-delta", id, delta: text },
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
