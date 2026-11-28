import type {
  LanguageModelV4CallOptions,
  LanguageModelV4Middleware,
} from "@ai-sdk/provider";
import { z } from "zod";
import {
  modelFreeResult,
  modelFreeStream,
} from "@/server/albert/infrastructure/modelFreeStep";

const CONSULTER_CENTRE_AIDE = "consulter_centre_aide";

const foundAnswerSchema = z.object({
  trouve: z.literal(true),
  reponse: z.string().trim().min(1),
});

/**
 * Rend la réponse du centre d'aide sans la faire réécrire par le modèle
 * (PIL-2081).
 *
 * `consulter_centre_aide` rend une réponse déjà rédigée, « à restituer sans
 * la compléter ». Le modèle la reformulait pourtant à chaque fois : 57 fois
 * sur 57 en eval (2026-11-28), dans une étape de 133 tokens en médiane, soit
 * la réponse écrite deux fois avant d'être affichée. Quand le tour n'a fait
 * que consulter le centre d'aide et qu'il a trouvé, le middleware rend cette
 * réponse telle quelle.
 *
 * Tout autre tour garde son étape : une réponse non trouvée, que le modèle
 * annonce lui-même, ou un tour qui lit aussi des données et doit les
 * rapprocher de la réponse.
 */
export const helpAnswerMiddleware: LanguageModelV4Middleware = {
  specificationVersion: "v4",

  wrapGenerate: async ({ doGenerate, params }) => {
    const answer = helpAnswer({ params });
    return answer === null ? doGenerate() : modelFreeResult({ text: answer });
  },

  wrapStream: async ({ doStream, params }) => {
    const answer = helpAnswer({ params });
    return answer === null
      ? doStream()
      : { stream: modelFreeStream({ text: answer }) };
  },
};

/**
 * La réponse trouvée, si le tour en cours se résume à un appel de
 * `consulter_centre_aide` : rien d'autre depuis la demande de l'utilisateur.
 */
function helpAnswer({
  params,
}: {
  params: LanguageModelV4CallOptions;
}): string | null {
  const lastUserIndex = params.prompt.findLastIndex(
    (message) => message.role === "user",
  );
  const turn = params.prompt.slice(lastUserIndex + 1);
  if (turn.length !== 2) return null;

  const [call, result] = turn;
  if (call.role !== "assistant" || result.role !== "tool") return null;

  const onlyHelpCalls = call.content.every(
    (part) =>
      part.type === "reasoning" ||
      (part.type === "tool-call" && part.toolName === CONSULTER_CENTRE_AIDE),
  );
  if (!onlyHelpCalls || result.content.length !== 1) return null;

  const [toolResult] = result.content;
  if (
    toolResult.type !== "tool-result" ||
    toolResult.toolName !== CONSULTER_CENTRE_AIDE ||
    toolResult.output.type !== "json"
  ) {
    return null;
  }

  const found = foundAnswerSchema.safeParse(toolResult.output.value);
  return found.success ? found.data.reponse : null;
}
