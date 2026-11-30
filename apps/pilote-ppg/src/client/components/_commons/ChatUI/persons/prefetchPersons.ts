import type { PiloteUIMessage } from "@/server/albert/PiloteUIMessage";
import { personIdsIn } from "@/shared/personne/personReference";

// Une seule requête par résultat d'outil : la procédure accepte 100 ids.
const MAX_PERSONS_PER_RESULT = 100;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * Les personnes qu'un résultat d'outil permet de citer : celles qu'un encart en
 * cours de rédaction annonce (`personnes`), et celles que le résultat référence.
 */
export const personIdsOfToolResult = ({
  output,
}: {
  output: unknown;
}): string[] => {
  const announced =
    isObject(output) && Array.isArray(output.personnes)
      ? output.personnes.filter((id): id is string => typeof id === "string")
      : [];
  const referenced = personIdsIn(JSON.stringify(output) ?? "");
  return [...new Set([...announced, ...referenced])].slice(
    0,
    MAX_PERSONS_PER_RESULT,
  );
};

/**
 * Demande les personnes des résultats d'outils pas encore lus. Le modèle met
 * une quarantaine de tokens à écrire une référence : résolue à l'arrivée du
 * résultat, la personne est en cache quand sa référence se termine.
 */
export const prefetchPersons = ({
  parts,
  readToolCallIds,
  prefetch,
}: {
  parts: PiloteUIMessage["parts"];
  /** Les appels d'outils déjà lus, complété au passage. */
  readToolCallIds: Set<string>;
  prefetch: (id: string) => void;
}): void => {
  for (const part of parts) {
    if (!("toolCallId" in part) || part.state !== "output-available") continue;
    if (readToolCallIds.has(part.toolCallId)) continue;

    readToolCallIds.add(part.toolCallId);
    personIdsOfToolResult({ output: part.output }).forEach(prefetch);
  }
};
