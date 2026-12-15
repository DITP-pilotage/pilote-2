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
//  - fill    : pastille de couleur pleine, teinte de la carte des niveaux
//  - ring    : trait du segment d'anneau de répartition, même teinte
export type CouleurIndice = {
  actif: string
  selection: string
  inactif: string
  badge: string
  texte: string
  fill: string
  ring: string
}

const COULEUR_PAR_INDICE: Record<IndiceConfiance, CouleurIndice> = {
  OBJECTIF_COMPROMIS: {
    actif: 'border-error bg-error text-white',
    selection: 'border-error bg-error-tinted text-error ring-1 ring-error',
    inactif: 'border-error-tinted bg-error-tinted text-error hover:border-error',
    badge: 'bg-error-tinted text-error',
    texte: 'text-error',
    fill: 'bg-confiance-objectif-compromis',
    ring: 'stroke-confiance-objectif-compromis',
  },
  APPUIS_NECESSAIRE: {
    actif: 'border-warning bg-warning text-white',
    selection: 'border-warning bg-warning-tinted text-warning ring-1 ring-warning',
    inactif: 'border-warning-tinted bg-warning-tinted text-warning hover:border-warning',
    badge: 'bg-warning-tinted text-warning',
    texte: 'text-warning',
    fill: 'bg-confiance-appuis-necessaires',
    ring: 'stroke-confiance-appuis-necessaires',
  },
  OBJECTIF_ATTEIGNABLE: {
    actif: 'border-green-bourgeon bg-green-bourgeon text-white',
    selection:
      'border-green-bourgeon bg-green-bourgeon-tinted text-green-bourgeon ring-1 ring-green-bourgeon',
    inactif:
      'border-green-bourgeon-tinted bg-green-bourgeon-tinted text-green-bourgeon hover:border-green-bourgeon',
    badge: 'bg-green-bourgeon-tinted text-green-bourgeon',
    texte: 'text-green-bourgeon',
    fill: 'bg-confiance-objectif-atteignable',
    ring: 'stroke-confiance-objectif-atteignable',
  },
  OBJECTIF_SECURISE: {
    actif: 'border-green-emeraude bg-green-emeraude text-white',
    selection:
      'border-green-emeraude bg-green-emeraude-tinted text-green-emeraude ring-1 ring-green-emeraude',
    inactif:
      'border-green-emeraude-tinted bg-green-emeraude-tinted text-green-emeraude hover:border-green-emeraude',
    badge: 'bg-green-emeraude-tinted text-green-emeraude',
    texte: 'text-green-emeraude',
    fill: 'bg-confiance-objectif-securise',
    ring: 'stroke-confiance-objectif-securise',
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
