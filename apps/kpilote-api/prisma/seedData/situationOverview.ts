// Cas de recette du bloc « En un coup d'œil » du tableau de bord (PIL-2005).
// ditp.admin lit ses indicateurs sur NAT-FR (individu racine) : c'est là que se
// posent les niveaux de confiance, et c'est la moyenne ou la somme nationale qui
// porte l'évolution.
//
// Avec le reste du seed, son bloc montre :
// - les cinq niveaux de confiance, « Non renseigné » compris ;
// - des évolutions défavorables à la baisse (IND-023, IND-033) et à la hausse
//   (IND-037), forcées ci-dessous ;
// - des cibles à renseigner (IND-001, IND-003, IND-004, IND-005, IND-033 : cible
//   attendue, aucun objectif sur NAT-FR).

import { round } from 'es-toolkit'

import { type IndiceConfiance } from '../../src/generated/prisma/enums.js'

export const NIVEAUX_CONFIANCE_INDIVIDU = 'NAT-FR'

// Un commentaire CONFIANCE publié par indicateur, signé ditp.admin. Les autres
// indicateurs de ditp.admin restent « Non renseigné ».
export const niveauxConfianceSeed: ReadonlyArray<{
  indicateur: string
  indice: IndiceConfiance
  texte: string
}> = [
  {
    indicateur: 'IND-001',
    indice: 'OBJECTIF_COMPROMIS',
    texte:
      'Le chômage remonte depuis deux trimestres, l’objectif de fin d’année est hors d’atteinte.',
  },
  {
    indicateur: 'IND-023',
    indice: 'OBJECTIF_COMPROMIS',
    texte: 'Les délais repartent à la hausse faute de renforts dans les caisses.',
  },
  {
    indicateur: 'IND-004',
    indice: 'APPUIS_NECESSAIRE',
    texte: 'Les délais baissent trop lentement : un appui des services centraux est demandé.',
  },
  {
    indicateur: 'IND-003',
    indice: 'OBJECTIF_ATTEIGNABLE',
    texte: 'Le déploiement suit le rythme prévu, sous réserve des raccordements en zone rurale.',
  },
  {
    indicateur: 'IND-037',
    indice: 'OBJECTIF_ATTEIGNABLE',
    texte: 'Indicateur de contexte, suivi sans difficulté particulière.',
  },
  {
    indicateur: 'IND-002',
    indice: 'OBJECTIF_SECURISE',
    texte: 'La trajectoire est tenue, aucune action supplémentaire n’est nécessaire.',
  },
]

// Facteur appliqué à la dernière valeur générée de chaque individu, contraire au
// sens souhaité. C'est l'agrégat national, lu sur NAT-FR, qui garantit l'évolution
// défavorable : quelques individus peuvent rester stables ou favorables, leur
// valeur précédente générée étant déjà plus basse (ou plus haute).
const UNFAVORABLE_LAST_VALEUR_FACTOR: ReadonlyMap<string, number> = new Map([
  // À la baisse : la dernière valeur monte de 10 %.
  ['IND-023', 1.1],
  ['IND-033', 1.1],
  // À la hausse : la dernière valeur baisse de 10 %.
  ['IND-037', 0.9],
])

// Précision des valeurs recalculées : la plus fine des valeurs générées.
const VALEUR_DECIMALS = 2

type ValeurSeed = {
  indicateurPublicId: string
  individuPublicId: string
  date: string
  valeur: number
}

export const applyUnfavorableLastValeur = <T extends ValeurSeed>(
  valeurs: ReadonlyArray<T>,
): ReadonlyArray<T> => {
  const [first] = valeurs
  const factor = first ? UNFAVORABLE_LAST_VALEUR_FACTOR.get(first.indicateurPublicId) : undefined
  if (factor === undefined) return valeurs
  const lastDate = valeurs.reduce((max, valeur) => (valeur.date > max ? valeur.date : max), '')
  return valeurs.map((valeur) =>
    valeur.date === lastDate
      ? { ...valeur, valeur: round(valeur.valeur * factor, VALEUR_DECIMALS) }
      : valeur,
  )
}
