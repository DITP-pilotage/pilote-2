import type { TerritoireIdentiteResult } from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";

/**
 * Les recherches qui n'ont pas besoin d'un modèle (PIL-2083) : un nom du
 * référentiel écrit tel quel, à la casse, aux accents et aux articles près.
 * Tout le reste (gentilé, ancienne région, regroupement, thème) reste au
 * sous-agent.
 */

export const EXACT_MATCH_REASONING =
  "Correspondance exacte avec le référentiel.";

/** Minuscules, sans accent ; traits d'union et apostrophes en espaces. */
export function normalizeName(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-'\u2019\u2018\u02bc]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** L'entrée dont l'identifiant ou le nom est la demande, s'il n'y en a qu'une. */
export function findByExactNameOrId<TItem extends { id: string; nom: string }>({
  query,
  items,
}: {
  query: string;
  items: TItem[];
}): TItem | null {
  const wanted = normalizeName(query);
  const matches = items.filter(
    (item) =>
      normalizeName(item.id) === wanted || normalizeName(item.nom) === wanted,
  );
  return matches.length === 1 ? matches[0] : null;
}

/** Ce qui sépare deux territoires nommés à la suite. */
const CONNECTORS = new Set([",", ";", "/", "et", "ou", "avec", "puis"]);

/** Ce qui précède un nom sans rien en dire. */
const SKIPPED_WORDS = new Set([
  "le",
  "la",
  "les",
  "l",
  "de",
  "du",
  "des",
  "d",
  "en",
  "dans",
  "sur",
  "pour",
  "au",
  "aux",
  "region",
  "departement",
]);

const tokenize = (text: string) =>
  normalizeName(text.replace(/[,;/]/g, " $& "))
    .split(" ")
    .filter((token) => token.length > 0);

/**
 * Les territoires que la demande nomme, quand elle ne fait que les nommer :
 * « la Normandie », « Nord, Gironde », « le Nord et la Gironde ». `null`
 * dès qu'un mot ne s'explique pas, pour laisser la demande au sous-agent.
 *
 * Deux noms à la suite exigent un séparateur : « Nord-Pas-de-Calais » est une
 * ancienne région, pas le Nord puis le Pas-de-Calais. Un nom porté par
 * plusieurs territoires (« La Réunion », région et département) n'est pas
 * tranché ici.
 */
export function resolveTerritoiresByName({
  query,
  territoires,
}: {
  query: string;
  territoires: TerritoireIdentiteResult[];
}): TerritoireIdentiteResult[] | null {
  const byName = Map.groupBy(territoires, (territoire) =>
    normalizeName(territoire.nom),
  );
  const names = [...byName.keys()]
    .map((name) => name.split(" "))
    .sort((left, right) => right.length - left.length);

  const tokens = tokenize(query);
  const found: TerritoireIdentiteResult[] = [];
  let position = 0;
  let separated = true;

  while (position < tokens.length) {
    const name = names.find((candidate) =>
      candidate.every((word, index) => tokens[position + index] === word),
    );
    if (name) {
      const matches = byName.get(name.join(" ")) ?? [];
      if (!separated || matches.length !== 1) return null;
      found.push(matches[0]);
      position += name.length;
      separated = false;
    } else if (CONNECTORS.has(tokens[position])) {
      separated = true;
      position += 1;
    } else if (SKIPPED_WORDS.has(tokens[position])) {
      position += 1;
    } else {
      return null;
    }
  }

  const codes = new Set(found.map((territoire) => territoire.code));
  return found.length > 0 && codes.size === found.length ? found : null;
}
