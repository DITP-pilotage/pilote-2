// Sous-onglets de l'onglet Résultats. Le premier s'ouvre par défaut.
export const INDICATEUR_SOUS_ONGLETS = ['evolution', 'commentaires'] as const
export type IndicateurSousOnglet = (typeof INDICATEUR_SOUS_ONGLETS)[number]
export const DEFAULT_INDICATEUR_SOUS_ONGLET: IndicateurSousOnglet = 'evolution'

// Ancres des sections du sous-onglet Commentaires : la palette ⌘K y renvoie.
export const INDICATEUR_SECTION_IDS = {
  confiance: 'niveaux-de-confiance',
  commentaires: 'commentaires',
} as const

export type IndicateurSection = keyof typeof INDICATEUR_SECTION_IDS
