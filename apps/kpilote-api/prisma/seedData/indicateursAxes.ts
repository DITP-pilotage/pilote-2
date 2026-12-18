import { type FonctionAgregationAxe } from '@pilote/kpilote-shared/axe'
import {
  type FonctionAgregation,
  type SensSouhaite,
  type UniteIndicateurCode,
} from '@pilote/kpilote-shared/indicateur'
import { groupBy, sumBy } from 'es-toolkit'

import { type ModaliteSeed, axesSeed } from './axes.js'

// Indicateurs de démonstration à axes (multifiltre, cf.
// docs/superpowers/specs/2026-11-12-kpilote-multifiltre-axes-design.md). Les
// valeurs sont saisies par département et par modalité feuille, et pour
// certains aussi aux niveaux agrégés de l'axe (PIL-2152) ; régions et France
// se calculent (chemin 1). Comme pour seedData/geo.ts, tout est déterministe
// (aucun random) : un seed relancé ne réécrit rien.
//
// Cube creux : certaines combinaisons n'ont jamais de valeur dans certains
// départements (`estAbsente`), pour montrer qu'elles ne comptent pas.

type AxeSeed = {
  axe: string
  // SUM par défaut. NONE : chaque niveau de l'axe se saisit, marginale comprise.
  fonction?: FonctionAgregationAxe
  // Modalités feuilles de l'axe, dans l'ordre (cf. seedData/axes.ts).
  modalites: ReadonlyArray<{ publicId: string; poids: number }>
}

type IndicateurAxesSeed = {
  publicId: string
  nom: string
  unite: UniteIndicateurCode
  // À la hausse par défaut.
  sensSouhaite?: SensSouhaite
  description: string
  // Fonction des référentiels (département → région → France), SUM par défaut.
  fonctionAgregation?: Exclude<FonctionAgregation, 'NONE'>
  // Axes dans l'ordre de déclaration. Une valeur par combinaison de modalités
  // feuilles (une par axe), pondérée par le produit des poids.
  axes: ReadonlyArray<AxeSeed>
  // Un seul axe : une valeur saisie aussi sur chaque modalité parente et sur
  // la marginale, moyenne des feuilles pondérée par leur effectif. Un taux ne se
  // somme pas, et sa moyenne simple n'est pas le taux d'ensemble : la valeur
  // agrégée se saisit.
  agregatsSaisis?: { effectifs: Readonly<Record<string, number>> }
  dates: ReadonlyArray<string>
  base: (indexDepartement: number) => number
  croissanceParDate: number
  decimales: number
}

// Taux d'emploi des sortants de formation par âge, saisi à tous les niveaux de
// l'axe. Deux indicateurs aux mêmes saisies, l'un sans calcul sur l'axe, l'autre
// en moyenne, montrent l'écart entre le taux d'ensemble et la moyenne simple des
// tranches.
const tauxEmploi = ({
  publicId,
  nom,
  description,
  fonction,
}: {
  publicId: string
  nom: string
  description: string
  fonction: FonctionAgregationAxe
}): IndicateurAxesSeed => ({
  publicId,
  nom,
  unite: 'POURCENTAGE',
  description,
  fonctionAgregation: 'AVG',
  axes: [
    {
      axe: 'AXE-TRANCHE-AGE',
      fonction,
      // Écart du taux de la tranche au taux du département.
      modalites: [
        { publicId: 'TRANCHE-16-17', poids: 0.7 },
        { publicId: 'TRANCHE-18-25', poids: 0.85 },
        { publicId: 'TRANCHE-26-44', poids: 1.1 },
        { publicId: 'TRANCHE-45-64', poids: 0.95 },
      ],
    },
  ],
  agregatsSaisis: {
    effectifs: {
      'TRANCHE-16-17': 5,
      'TRANCHE-18-25': 25,
      'TRANCHE-26-44': 45,
      'TRANCHE-45-64': 25,
    },
  },
  dates: ['2025-01-01', '2025-04-01', '2025-07-01', '2025-10-01'],
  base: (indexDepartement) => 55 + ((indexDepartement * 13) % 20),
  croissanceParDate: 0.03,
  decimales: 1,
})

export const indicateursAxesSeed: ReadonlyArray<IndicateurAxesSeed> = [
  {
    publicId: 'IND-101',
    nom: 'Lignes fibre raccordées, par opérateur',
    unite: 'VALEUR_UNITAIRE',
    description:
      'Nombre de lignes FttH raccordées, saisi par département et par opérateur. « Tous opérateurs » est la somme des opérateurs présents dans le département.',
    axes: [
      {
        axe: 'AXE-OPERATEUR',
        modalites: [
          { publicId: 'OP-ORANGE', poids: 0.4 },
          { publicId: 'OP-SFR', poids: 0.25 },
          { publicId: 'OP-FREE', poids: 0.2 },
          { publicId: 'OP-BOUYGUES', poids: 0.15 },
        ],
      },
    ],
    dates: Array.from({ length: 12 }, (_, i) => `2025-${String(i + 1).padStart(2, '0')}-01`),
    base: (indexDepartement) => 20_000 + ((indexDepartement * 7_919) % 60_000),
    croissanceParDate: 0.02,
    decimales: 0,
  },
  {
    publicId: 'IND-102',
    nom: 'Montant des fraudes détectées, par type',
    unite: 'MILLIONS_EUROS',
    // Le seul indicateur à axes à la baisse : son montant recule de 5 % par
    // trimestre, vers une cible 30 % sous le niveau de départ.
    sensSouhaite: 'BAISSE',
    description:
      'Montant des fraudes détectées, saisi par département et par type de fraude. Les familles (fiscale, sociale) et « Toutes fraudes » sont des sommes. Indicateur à la baisse : on cherche à réduire ce montant.',
    axes: [
      {
        axe: 'AXE-FRAUDE',
        modalites: [
          { publicId: 'FR-TVA', poids: 0.35 },
          { publicId: 'FR-IR', poids: 0.15 },
          { publicId: 'FR-IS', poids: 0.2 },
          { publicId: 'FR-COTISATIONS', poids: 0.2 },
          { publicId: 'FR-PRESTATIONS', poids: 0.1 },
        ],
      },
    ],
    dates: ['2025-01-01', '2025-04-01', '2025-07-01', '2025-10-01'],
    base: (indexDepartement) => 2 + ((indexDepartement * 37) % 18),
    croissanceParDate: -0.05,
    decimales: 2,
  },
  {
    publicId: 'IND-103',
    nom: 'Montant des fraudes détectées chez les opérateurs télécom, par opérateur et par type',
    unite: 'MILLIONS_EUROS',
    description:
      'Montant des fraudes détectées, saisi par département, par opérateur et par type de fraude. Deux axes : « Tous opérateurs » et « Toutes fraudes » sont des sommes ; l’opérateur, déclaré en premier, se combine en premier.',
    axes: [
      {
        axe: 'AXE-OPERATEUR',
        modalites: [
          { publicId: 'OP-ORANGE', poids: 0.4 },
          { publicId: 'OP-SFR', poids: 0.25 },
          { publicId: 'OP-FREE', poids: 0.2 },
          { publicId: 'OP-BOUYGUES', poids: 0.15 },
        ],
      },
      {
        axe: 'AXE-FRAUDE',
        modalites: [
          { publicId: 'FR-TVA', poids: 0.35 },
          { publicId: 'FR-IR', poids: 0.15 },
          { publicId: 'FR-IS', poids: 0.2 },
          { publicId: 'FR-COTISATIONS', poids: 0.2 },
          { publicId: 'FR-PRESTATIONS', poids: 0.1 },
        ],
      },
    ],
    dates: ['2025-01-01', '2025-04-01', '2025-07-01', '2025-10-01'],
    base: (indexDepartement) => 1 + ((indexDepartement * 23) % 9),
    croissanceParDate: 0.04,
    decimales: 2,
  },
  tauxEmploi({
    publicId: 'IND-105',
    nom: 'Taux d’emploi des sortants de formation, par âge',
    description:
      'Part des sortants de formation en emploi six mois après, saisie par département pour chaque tranche, chaque classe d’âge et l’ensemble. L’axe n’a pas de méthode de calcul : chaque niveau affiche le taux saisi, pondéré par les effectifs. Régions et France en moyenne des départements.',
    fonction: 'NONE',
  }),
  tauxEmploi({
    publicId: 'IND-106',
    nom: 'Taux d’emploi des sortants de formation, par âge (moyenne simple)',
    description:
      'Mêmes saisies que IND-105, mais l’axe est en moyenne : classes d’âge et ensemble sont la moyenne simple des tranches, et les taux saisis à ces niveaux ne sont pas lus. Régions et France en moyenne des départements.',
    fonction: 'AVG',
  }),
  // Démonstration de l'import aux niveaux agrégés (PIL-2155) : deux indicateurs
  // sans valeur, qui se remplissent par les fichiers de `docs/demo/import-niveaux-agreges/`.
  // L'un accepte « Tous » et les classes d'âge, l'autre, en moyenne, les refuse.
  {
    ...tauxEmploi({
      publicId: 'IND-107',
      nom: 'Démo import : taux d’emploi des sortants de formation, par âge',
      description:
        'Indicateur de démonstration, sans valeur au départ : il se remplit par import. L’axe n’a pas de méthode de calcul : on importe chaque tranche, chaque classe d’âge et l’ensemble (« Tous »).',
      fonction: 'NONE',
    }),
    dates: [],
  },
  {
    ...tauxEmploi({
      publicId: 'IND-108',
      nom: 'Démo import : taux d’emploi des sortants de formation, par âge (moyenne)',
      description:
        'Indicateur de démonstration, sans valeur au départ : il se remplit par import. L’axe est en moyenne : seules les tranches s’importent, les classes d’âge et l’ensemble se calculent.',
      fonction: 'AVG',
    }),
    dates: [],
  },
]

// Combinaisons de modalités feuilles, une par axe, dans l'ordre des axes. Avec
// un seul axe, une combinaison par modalité, dans l'ordre de l'axe.
const combinaisons = (
  axes: ReadonlyArray<AxeSeed>,
): ReadonlyArray<{ modalitePublicIds: ReadonlyArray<string>; poids: number }> =>
  axes.reduce<ReadonlyArray<{ modalitePublicIds: ReadonlyArray<string>; poids: number }>>(
    (acc, axe) =>
      acc.flatMap((combinaison) =>
        axe.modalites.map((modalite) => ({
          modalitePublicIds: [...combinaison.modalitePublicIds, modalite.publicId],
          poids: combinaison.poids * modalite.poids,
        })),
      ),
    [{ modalitePublicIds: [], poids: 1 }],
  )

// La première combinaison est présente partout ; les autres manquent dans
// quelques départements.
const estAbsente = (indexDepartement: number, indexCombinaison: number): boolean =>
  indexCombinaison > 0 && (indexDepartement * 7 + indexCombinaison * 3) % 11 === 0

const arrondir = (valeur: number, decimales: number): number => {
  const facteur = 10 ** decimales
  return Math.round(valeur * facteur) / facteur
}

type ValeurAxesSeed = {
  individuPublicId: string
  modalitePublicIds: ReadonlyArray<string>
  date: string
  valeur: number
}

export const buildValeursAxes = ({
  indicateur,
  departementPublicIds,
}: {
  indicateur: (typeof indicateursAxesSeed)[number]
  departementPublicIds: ReadonlyArray<string>
}): ReadonlyArray<ValeurAxesSeed> => {
  const feuilles = buildValeursFeuilles({ indicateur, departementPublicIds })
  return [...feuilles, ...buildAgregatsSaisis({ indicateur, feuilles })]
}

const buildValeursFeuilles = ({
  indicateur,
  departementPublicIds,
}: {
  indicateur: (typeof indicateursAxesSeed)[number]
  departementPublicIds: ReadonlyArray<string>
}): ReadonlyArray<ValeurAxesSeed> =>
  departementPublicIds.flatMap((individuPublicId, indexDepartement) =>
    combinaisons(indicateur.axes).flatMap(({ modalitePublicIds, poids }, indexCombinaison) =>
      estAbsente(indexDepartement, indexCombinaison)
        ? []
        : indicateur.dates.map((date, indexDate) => ({
            individuPublicId,
            modalitePublicIds,
            date,
            valeur: arrondir(
              indicateur.base(indexDepartement) *
                poids *
                (1 + indicateur.croissanceParDate * indexDate),
              indicateur.decimales,
            ),
          })),
    ),
  )

// Les ancêtres de chaque modalité d'un axe, du plus proche au plus lointain.
const ancestorsByModalite = (axePublicId: string): ReadonlyMap<string, ReadonlyArray<string>> => {
  const ancestors = new Map<string, ReadonlyArray<string>>()
  const visit = (modalites: ReadonlyArray<ModaliteSeed>, parents: ReadonlyArray<string>) => {
    for (const modalite of modalites) {
      ancestors.set(modalite.publicId, parents)
      visit(modalite.enfants ?? [], [modalite.publicId, ...parents])
    }
  }
  visit(axesSeed.find((axe) => axe.publicId === axePublicId)?.modalites ?? [], [])
  return ancestors
}

// La marginale : l'axe absent de la combinaison.
const MARGINALE = ''

// Pour chaque département et chaque date, une valeur sur chaque modalité parente
// et sur la marginale : la moyenne de ses feuilles présentes, pondérée par leur effectif.
const buildAgregatsSaisis = ({
  indicateur,
  feuilles,
}: {
  indicateur: (typeof indicateursAxesSeed)[number]
  feuilles: ReadonlyArray<ValeurAxesSeed>
}): ReadonlyArray<ValeurAxesSeed> => {
  const { agregatsSaisis, axes } = indicateur
  if (!agregatsSaisis) return []
  const [axe] = axes
  if (!axe || axes.length > 1) {
    throw new Error(`${indicateur.publicId} : agrégats saisis sur un seul axe`)
  }
  const ancestors = ancestorsByModalite(axe.axe)
  const contributions = feuilles.flatMap((feuille) => {
    const modalite = feuille.modalitePublicIds[0] ?? MARGINALE
    const effectif = agregatsSaisis.effectifs[modalite] ?? 0
    return [...(ancestors.get(modalite) ?? []), MARGINALE].map((niveau) => ({
      ...feuille,
      niveau,
      effectif,
    }))
  })
  const groups = groupBy(
    contributions,
    (contribution) =>
      `${contribution.individuPublicId}|${contribution.date}|${contribution.niveau}`,
  )
  return Object.values(groups).flatMap((group) => {
    const [first] = group
    const effectif = sumBy(group, (contribution) => contribution.effectif)
    if (!first || effectif === 0) return []
    return [
      {
        individuPublicId: first.individuPublicId,
        modalitePublicIds: first.niveau === MARGINALE ? [] : [first.niveau],
        date: first.date,
        valeur: arrondir(
          sumBy(group, (contribution) => contribution.valeur * contribution.effectif) / effectif,
          indicateur.decimales,
        ),
      },
    ]
  })
}

// Objectif de fin d'année par département, sur la marginale : le niveau de départ
// augmenté de 30 %, ou réduit de 30 % pour un indicateur à la baisse. Les
// régions et la France le calculent.
const AMBITION = 0.3

const facteurCible = (sensSouhaite: SensSouhaite | undefined): number =>
  sensSouhaite === 'BAISSE' ? 1 - AMBITION : 1 + AMBITION

export const buildObjectifsAxes = ({
  indicateur,
  departementPublicIds,
}: {
  indicateur: (typeof indicateursAxesSeed)[number]
  departementPublicIds: ReadonlyArray<string>
}): ReadonlyArray<{ individuPublicId: string; dateCible: string; valeurCible: number }> =>
  departementPublicIds.map((individuPublicId, indexDepartement) => ({
    individuPublicId,
    dateCible: '2025-12-01',
    valeurCible: arrondir(
      indicateur.base(indexDepartement) * facteurCible(indicateur.sensSouhaite),
      indicateur.decimales,
    ),
  }))
