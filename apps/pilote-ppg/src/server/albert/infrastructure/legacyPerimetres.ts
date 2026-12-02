import type { ModelMessage } from "ai";

/** Les noms de périmètre d'avant leur renommage, que portent les conversations déjà enregistrées. */
const RENAMED_PERIMETRE_TYPES: Record<string, string> = {
  TOUTES_REGIONS: "HABILITATION_REGION",
  TOUS_DEPARTEMENTS: "HABILITATION_DEPARTEMENT",
  TOUS_TERRITOIRES: "HABILITATION_TERRITOIRE",
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function renameInput(input: unknown): unknown {
  if (!isRecord(input) || !isRecord(input.perimetre)) return input;

  const { type } = input.perimetre;
  const renamed =
    typeof type === "string" ? RENAMED_PERIMETRE_TYPES[type] : undefined;
  return renamed === undefined
    ? input
    : { ...input, perimetre: { ...input.perimetre, type: renamed } };
}

/**
 * Écrit les périmètres des appels d'outils passés sous leur nom actuel. Devant
 * un ancien nom dans l'historique, le modèle le recopiait quand la suite
 * portait sur le même périmètre (6 essais sur 8) : l'appel était refusé, puis
 * refait.
 */
export function renameLegacyPerimetres({
  messages,
}: {
  messages: ModelMessage[];
}): ModelMessage[] {
  return messages.map((message) => {
    if (message.role !== "assistant" || typeof message.content === "string") {
      return message;
    }

    return {
      ...message,
      content: message.content.map((part) =>
        part.type === "tool-call"
          ? { ...part, input: renameInput(part.input) }
          : part,
      ),
    };
  });
}
