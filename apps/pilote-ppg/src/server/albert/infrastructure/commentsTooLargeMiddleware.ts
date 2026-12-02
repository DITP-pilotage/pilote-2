import type {
  LanguageModelV4CallOptions,
  LanguageModelV4Middleware,
} from "@ai-sdk/provider";
import { z } from "zod";
import {
  modelFreeResult,
  modelFreeStream,
} from "@/server/albert/infrastructure/modelFreeStep";

const GET_CHANTIER_COMMENTAIRES = "get_chantier_commentaires";

/** Les outils qui ne font que trouver de quoi parle la demande. */
const SEARCH_TOOLS = [
  "search_chantiers",
  "search_territoires",
  "search_indicateurs",
];

const tooLargeSchema = z.object({
  trop_volumineux: z.literal(true),
  message: z.string().trim().min(1),
});

/**
 * Rend tel quel le message de `get_chantier_commentaires` quand le périmètre
 * est trop volumineux pour être lu (PIL-2104).
 *
 * Le message est déjà rédigé : il dit que le volume dépasse la limite et
 * liste les périmètres à préciser. Rédigée par le modèle, la réponse variait
 * d'un essai à l'autre et oubliait parfois de proposer de préciser. Quand le
 * tour n'a fait que chercher puis lire ces commentaires, le middleware rend
 * le message à sa place.
 *
 * Un tour qui lit aussi d'autres données garde son étape : le modèle doit les
 * restituer avec le message.
 */
export const commentsTooLargeMiddleware: LanguageModelV4Middleware = {
  specificationVersion: "v4",

  wrapGenerate: async ({ doGenerate, params }) => {
    const message = tooLargeMessage({ params });
    return message === null ? doGenerate() : modelFreeResult({ text: message });
  },

  wrapStream: async ({ doStream, params }) => {
    const message = tooLargeMessage({ params });
    return message === null
      ? doStream()
      : { stream: modelFreeStream({ text: message }) };
  },
};

function tooLargeMessage({
  params,
}: {
  params: LanguageModelV4CallOptions;
}): string | null {
  const lastUserIndex = params.prompt.findLastIndex(
    (message) => message.role === "user",
  );
  const turn = params.prompt.slice(lastUserIndex + 1);
  const lastMessage = turn.at(-1);
  if (lastMessage?.role !== "tool" || lastMessage.content.length !== 1) {
    return null;
  }

  const onlySearchesAndComments = turn.every(
    (message) =>
      message.role !== "assistant" ||
      message.content.every(
        (part) =>
          part.type !== "tool-call" ||
          part.toolName === GET_CHANTIER_COMMENTAIRES ||
          SEARCH_TOOLS.includes(part.toolName),
      ),
  );
  if (!onlySearchesAndComments) return null;

  const [toolResult] = lastMessage.content;
  if (
    toolResult.type !== "tool-result" ||
    toolResult.toolName !== GET_CHANTIER_COMMENTAIRES ||
    toolResult.output.type !== "json"
  ) {
    return null;
  }

  const tooLarge = tooLargeSchema.safeParse(toolResult.output.value);
  return tooLarge.success ? tooLarge.data.message : null;
}
