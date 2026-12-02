import type {
  LanguageModelV4CallOptions,
  LanguageModelV4Middleware,
} from "@ai-sdk/provider";
import {
  modelFreeResult,
  modelFreeStream,
} from "@/server/albert/infrastructure/modelFreeStep";
import { isPrecisionRequest } from "@/server/albert/tools/sortieIndicateursACompleter";

export const CHOICE_CLOSING_SENTENCE = "Choisissez une option pour continuer.";

const CLARIFY_WITH_CHOICES = "clarify_with_choices";
/** Les outils de données qui affichent eux-mêmes un choix, quand il leur manque une précision. */
const PRECISION_TOOLS = ["get_indicateurs_a_completer", "get_personnes"];

/**
 * Clôt le tour sans appeler le modèle quand l'étape précédente n'a fait
 * qu'afficher des choix (PIL-2079).
 *
 * Après `clarify_with_choices`, ou une demande de précision de
 * `get_indicateurs_a_completer` ou de `get_personnes`, il n'y a rien à lire : l'utilisateur doit
 * choisir. Le modèle repartait pourtant pour une étape, 160 tokens écrits en
 * médiane. Sur 66 tours d'eval (2026-11-28), elle rendait la phrase de
 * clôture 54 fois, un autre texte 8 fois, et rappelait un outil de choix 4
 * fois. Le middleware rend la phrase à sa place : la conversation garde la
 * même forme, sans l'attente ni les écarts.
 */
export const choiceClosingMiddleware: LanguageModelV4Middleware = {
  specificationVersion: "v4",

  wrapGenerate: async ({ doGenerate, params }) =>
    awaitsChoice({ params })
      ? modelFreeResult({ text: CHOICE_CLOSING_SENTENCE })
      : doGenerate(),

  wrapStream: async ({ doStream, params }) =>
    awaitsChoice({ params })
      ? { stream: modelFreeStream({ text: CHOICE_CLOSING_SENTENCE }) }
      : doStream(),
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
          (PRECISION_TOOLS.includes(toolName) &&
            isPrecisionRequest({ value: output.value }))),
    )
  );
}
