import { type SaisieTronquee } from '@/valeurAvancement/resolveSerieNoeud'

// Le point qui porte une valeur : un individu et une combinaison de modalités
// (la combinaison vide pour un indicateur sans axe). Concept de domaine, pas
// de table.
export type Cellule = {
  individuId: string
  combinaisonId: string
}

// Clé d'une cellule pour les caches et les index en mémoire. L'individu seul ne
// suffit pas : un même individu peut être calculé pour plusieurs combinaisons
// dans une même lecture (ex. Orange, SFR et la marginale des opérateurs).
export const celluleKey = ({ individuId, combinaisonId }: Cellule): string =>
  `${individuId}~${combinaisonId}`

// Les saisies d'une cellule, telles que chargées (tronquées par bucket).
export type SaisiesCellule = Cellule & { saisies: ReadonlyArray<SaisieTronquee> }
