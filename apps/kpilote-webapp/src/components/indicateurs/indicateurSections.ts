// Ancres des sections de l'onglet Résultats : la palette ⌘K y renvoie.
export const INDICATEUR_SECTION_IDS = {
  confiance: 'niveaux-de-confiance',
  evolution: 'evolution-et-repartition',
  commentaires: 'commentaires',
} as const

export type IndicateurSection = keyof typeof INDICATEUR_SECTION_IDS
