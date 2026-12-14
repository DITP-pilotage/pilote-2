import { type IndiceConfiance } from '@pilote/kpilote-shared/niveauConfiance'

export type NiveauConfianceAffichage = { indice: IndiceConfiance; label: string }

// Classes Tailwind par indice. Écrites en entier (pas de concaténation) pour
// rester détectables par le scanner de contenu de Tailwind.
//  - actif   : état sélectionné (fond foncé, texte blanc)
//  - inactif : état non sélectionné (fond clair, texte coloré)
//  - badge   : pastille de lecture seule (fond clair, texte coloré)
//  - texte   : couleur de texte seule (affichage inline)
//  - selection : pastille de filtre sélectionnée (fond clair gardé, contour marqué :
//    le picto météo reste lisible)
//  - aplat   : pastille de couleur pleine, teinte de la carte des niveaux
//  - anneau  : trait du segment d'anneau de répartition, même teinte
export type CouleurIndice = {
  actif: string
  selection: string
  inactif: string
  badge: string
  texte: string
  aplat: string
  anneau: string
}

const COULEUR_PAR_INDICE: Record<IndiceConfiance, CouleurIndice> = {
  OBJECTIF_COMPROMIS: {
    actif: 'border-error bg-error text-white',
    selection: 'border-error bg-error-tinted text-error ring-1 ring-error',
    inactif: 'border-error-tinted bg-error-tinted text-error hover:border-error',
    badge: 'bg-error-tinted text-error',
    texte: 'text-error',
    aplat: 'bg-confiance-objectif-compromis',
    anneau: 'stroke-confiance-objectif-compromis',
  },
  APPUIS_NECESSAIRE: {
    actif: 'border-orange-terre-battue bg-orange-terre-battue text-white',
    selection:
      'border-orange-terre-battue bg-orange-terre-battue-tinted text-orange-terre-battue ring-1 ring-orange-terre-battue',
    inactif:
      'border-orange-terre-battue-tinted bg-orange-terre-battue-tinted text-orange-terre-battue hover:border-orange-terre-battue',
    badge: 'bg-orange-terre-battue-tinted text-orange-terre-battue',
    texte: 'text-orange-terre-battue',
    aplat: 'bg-confiance-appuis-necessaires',
    anneau: 'stroke-confiance-appuis-necessaires',
  },
  OBJECTIF_ATTEIGNABLE: {
    actif: 'border-yellow-tournesol bg-yellow-tournesol text-white',
    selection:
      'border-yellow-tournesol bg-yellow-tournesol-tinted text-yellow-tournesol ring-1 ring-yellow-tournesol',
    inactif:
      'border-yellow-tournesol-tinted bg-yellow-tournesol-tinted text-yellow-tournesol hover:border-yellow-tournesol',
    badge: 'bg-yellow-tournesol-tinted text-yellow-tournesol',
    texte: 'text-yellow-tournesol',
    aplat: 'bg-confiance-objectif-atteignable',
    anneau: 'stroke-confiance-objectif-atteignable',
  },
  OBJECTIF_SECURISE: {
    actif: 'border-success bg-success text-white',
    selection: 'border-success bg-success-tinted text-success ring-1 ring-success',
    inactif: 'border-success-tinted bg-success-tinted text-success hover:border-success',
    badge: 'bg-success-tinted text-success',
    texte: 'text-success',
    aplat: 'bg-confiance-objectif-securise',
    anneau: 'stroke-confiance-objectif-securise',
  },
}

// Libellés métier (alignés sur pilote-ppg), du plus dégradé au plus serein.
const LABEL_PAR_INDICE: Record<IndiceConfiance, string> = {
  OBJECTIF_COMPROMIS: 'Objectifs compromis',
  APPUIS_NECESSAIRE: 'Appuis nécessaires',
  OBJECTIF_ATTEIGNABLE: 'Objectifs atteignables',
  OBJECTIF_SECURISE: 'Objectifs sécurisés',
}

const ICONE_METEO_PAR_INDICE: Record<IndiceConfiance, string> = {
  OBJECTIF_COMPROMIS: '/img/meteo/orage.svg',
  APPUIS_NECESSAIRE: '/img/meteo/nuage.svg',
  OBJECTIF_ATTEIGNABLE: '/img/meteo/couvert.svg',
  OBJECTIF_SECURISE: '/img/meteo/soleil.svg',
}

export const iconeMeteoIndice = (indice: IndiceConfiance): string => ICONE_METEO_PAR_INDICE[indice]

// Ordre d'affichage du sélecteur, du plus dégradé au plus serein.
const ORDRE_SELECTEUR: readonly IndiceConfiance[] = [
  'OBJECTIF_COMPROMIS',
  'APPUIS_NECESSAIRE',
  'OBJECTIF_ATTEIGNABLE',
  'OBJECTIF_SECURISE',
]

export const couleurIndice = (indice: IndiceConfiance): CouleurIndice => COULEUR_PAR_INDICE[indice]

export const NIVEAUX_CONFIANCE: readonly NiveauConfianceAffichage[] = ORDRE_SELECTEUR.map(
  (indice) => ({
    indice,
    label: LABEL_PAR_INDICE[indice],
  }),
)

export const niveauConfianceFromIndice = (indice: IndiceConfiance): NiveauConfianceAffichage => ({
  indice,
  label: LABEL_PAR_INDICE[indice],
})
