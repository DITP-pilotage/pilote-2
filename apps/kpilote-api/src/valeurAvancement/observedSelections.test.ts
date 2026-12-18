import { type FonctionAgregationAxe } from '@pilote/kpilote-shared/axe'
import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'
import { describe, expect, it } from 'vitest'

import { type AxesIndicateur } from '@/axe/loadAxesIndicateur'
import { type Selection } from '@/axe/modalites'
import { parseBucket } from '@/framework/bucket'
import { Decimal } from '@/framework/decimal'
import { type IndividuRef } from '@/individu/individuRef'
import { type SaisiesCellule } from '@/valeurAvancement/cellule'
import {
  groupObservedSelections,
  listObservedSelections,
} from '@/valeurAvancement/observedSelections'
import { buildResolution } from '@/valeurAvancement/resolution'
import { type PointInterne, type SaisieTronquee } from '@/valeurAvancement/serieCellule'

// Ces tests documentent les sélections observées : celles qu'on calcule pour un individu,
// parmi celles qu'on demande. Deux axes, des combinaisons écrites « Âge · Contrat », et une
// petite hiérarchie d'individus.
//
//   Âge        marginale              Contrat    marginale        France
//              ├── Jeunes                        ├── CDI          └── PACA
//              │   ├── 16-17 ans                 └── CDD              ├── 84
//              │   └── 18-25 ans                                      └── 13
//              └── Adultes
//                  └── 26-44 ans
//
// Le pays et la région se calculent à partir de leurs enfants ; les départements sont saisis.

const AGE = 'age'
const CONTRAT = 'contrat'
const MARGINALE = 'marginale'
const DATE = new Date('2026-01-01')

const modalite = ({
  nom,
  axeId,
  parent = null,
}: {
  nom: string
  axeId: string
  parent?: string | null
}) => ({
  id: nom,
  publicId: nom,
  axeId,
  niveauAxeId: `niveau-${axeId}`,
  nom,
  parentId: parent,
  createdAt: DATE,
  updatedAt: DATE,
})

const axesOf = ({ age }: { age: FonctionAgregationAxe }): AxesIndicateur => ({
  declarations: [
    { indicateurId: 'indicateur', axeId: AGE, ordre: 1, fonction: age, createdAt: DATE },
    { indicateurId: 'indicateur', axeId: CONTRAT, ordre: 2, fonction: 'SUM', createdAt: DATE },
  ],
  modalites: [
    modalite({ nom: 'Jeunes', axeId: AGE }),
    modalite({ nom: '16-17 ans', axeId: AGE, parent: 'Jeunes' }),
    modalite({ nom: '18-25 ans', axeId: AGE, parent: 'Jeunes' }),
    modalite({ nom: 'Adultes', axeId: AGE }),
    modalite({ nom: '26-44 ans', axeId: AGE, parent: 'Adultes' }),
    modalite({ nom: 'CDI', axeId: CONTRAT }),
    modalite({ nom: 'CDD', axeId: CONTRAT }),
  ],
})

const REF_PAYS = 'pays'
const REF_REGION = 'region'
const REF_DEPARTEMENT = 'departement'

const individu = ({ nom, referentielId }: { nom: string; referentielId: string }): IndividuRef => ({
  id: nom,
  publicId: nom,
  referentielId,
})

const FRANCE = individu({ nom: 'France', referentielId: REF_PAYS })
const PACA = individu({ nom: 'PACA', referentielId: REF_REGION })
const D84 = individu({ nom: '84', referentielId: REF_DEPARTEMENT })
const D13 = individu({ nom: '13', referentielId: REF_DEPARTEMENT })

// Lit « Jeunes · marginale » : la marginale est l'absence de l'axe.
const modalitesOf = (label: string): Map<string, string> => {
  const [age = MARGINALE, contrat = MARGINALE] = label.split(' · ')
  const modaliteByAxe = new Map<string, string>()
  if (age !== MARGINALE) modaliteByAxe.set(AGE, age)
  if (contrat !== MARGINALE) modaliteByAxe.set(CONTRAT, contrat)
  return modaliteByAxe
}

const SAISIE: SaisieTronquee = {
  bucket: parseBucket('2026-01-01'),
  dateOrigine: parseBucket('2026-01-01'),
  valeur: new Decimal(1),
}
const POINT: PointInterne = { type: 'saisie', ...SAISIE }

// Les saisies d'un individu sur une combinaison, désignée par son libellé.
const cellule = ({
  individu: { id },
  combinaison,
  saisies = [SAISIE],
}: {
  individu: IndividuRef
  combinaison: string
  saisies?: SaisieTronquee[]
}): SaisiesCellule => ({ individuId: id, combinaisonId: combinaison, saisies })

// Une résolution qui demande les sélections `demandees`, et qui connaît les modalités des
// combinaisons saisies (en production, `runResolutionStep` les charge avant).
const setup = ({
  demandees,
  cellules = [],
  age = 'SUM',
}: {
  demandees: ReadonlyArray<string>
  cellules?: ReadonlyArray<SaisiesCellule>
  age?: FonctionAgregationAxe
}) => {
  const selectionByLabel = new Map<string, Selection>(
    demandees.map((label) => [label, modalitesOf(label)]),
  )
  const resolution = buildResolution({
    indicateurId: 'indicateur',
    individusCibles: [FRANCE],
    dateTrunc: 'month',
    selections: [...selectionByLabel.values()],
    window: { type: 'ALL' },
    metadata: {
      hierarchy: {
        enfantsByParent: new Map([
          [FRANCE.id, [PACA]],
          [PACA.id, [D84, D13]],
        ]),
        fonctionAgregationByReferentiel: new Map<string, FonctionAgregation>([
          [REF_PAYS, 'SUM'],
          [REF_REGION, 'SUM'],
        ]),
      },
      axes: axesOf({ age }),
      emptyCombinaisonId: null,
    },
  })
  for (const { combinaisonId } of cellules) {
    resolution.modalitesByCombinaison.set(combinaisonId, modalitesOf(combinaisonId))
  }
  const labelBySelection = new Map(
    [...selectionByLabel].map(([label, selection]) => [selection, label]),
  )
  // Les libellés des sélections, triés : l'ordre d'un ensemble ne compte pas.
  const labelsOf = (selections: Iterable<Selection> = []): string[] =>
    [...selections].map((selection) => labelBySelection.get(selection) ?? '?').sort()
  const selectionOf = (label: string): Selection => selectionByLabel.get(label) ?? new Map()
  return { resolution, cellules, labelsOf, selectionOf }
}

describe.concurrent('groupObservedSelections', () => {
  it('réunit, pour chaque individu saisi, les sélections demandées que ses saisies alimentent', () => {
    const { resolution, cellules, labelsOf } = setup({
      demandees: ['marginale · marginale', 'Jeunes · marginale', 'Adultes · CDI'],
      cellules: [
        // Alimente « Jeunes · marginale » et « marginale · marginale ».
        cellule({ individu: D84, combinaison: '16-17 ans · CDI' }),
        // Alimente « marginale · marginale », mais pas « Adultes · CDI » : c'est un CDD.
        cellule({ individu: D84, combinaison: '26-44 ans · CDD' }),
        cellule({ individu: D13, combinaison: '26-44 ans · CDI' }),
      ],
    })

    const observedBySaisi = groupObservedSelections({ resolution, cellules })

    expect(labelsOf(observedBySaisi.get(D84.id))).toEqual([
      'Jeunes · marginale',
      'marginale · marginale',
    ])
    expect(labelsOf(observedBySaisi.get(D13.id))).toEqual([
      'Adultes · CDI',
      'marginale · marginale',
    ])
  })

  it('ne retient que les sélections demandées', () => {
    const { resolution, cellules, labelsOf } = setup({
      demandees: ['Adultes · marginale'],
      cellules: [cellule({ individu: D84, combinaison: '16-17 ans · CDI' })],
    })

    const observedBySaisi = groupObservedSelections({ resolution, cellules })

    expect(labelsOf(observedBySaisi.get(D84.id))).toEqual([])
  })

  it('ignore une cellule chargée sans saisie', () => {
    const { resolution, cellules } = setup({
      demandees: ['marginale · marginale'],
      cellules: [cellule({ individu: D84, combinaison: '16-17 ans · CDI', saisies: [] })],
    })

    expect(groupObservedSelections({ resolution, cellules }).has(D84.id)).toBe(false)
  })

  it('ignore une saisie qui n’est pas lue : « Jeunes » se calcule sur un axe en somme', () => {
    const { resolution, cellules, labelsOf } = setup({
      demandees: ['marginale · marginale', 'Jeunes · marginale', 'Jeunes · CDI'],
      cellules: [cellule({ individu: D84, combinaison: 'Jeunes · CDI' })],
    })

    const observedBySaisi = groupObservedSelections({ resolution, cellules })

    expect(labelsOf(observedBySaisi.get(D84.id))).toEqual([])
  })

  it('sur un axe sans calcul, une saisie n’alimente que son propre niveau de cet axe', () => {
    const { resolution, cellules, labelsOf } = setup({
      age: 'NONE',
      demandees: ['marginale · marginale', 'Jeunes · marginale', '16-17 ans · marginale'],
      cellules: [
        cellule({ individu: D84, combinaison: '16-17 ans · CDI' }),
        // Sur un axe sans calcul, « Jeunes » se saisit et se lit.
        cellule({ individu: D13, combinaison: 'Jeunes · CDI' }),
      ],
    })

    const observedBySaisi = groupObservedSelections({ resolution, cellules })

    expect(labelsOf(observedBySaisi.get(D84.id))).toEqual(['16-17 ans · marginale'])
    expect(labelsOf(observedBySaisi.get(D13.id))).toEqual(['Jeunes · marginale'])
  })
})

describe.concurrent('listObservedSelections', () => {
  const demandees = ['marginale · marginale', 'Jeunes · marginale', 'Adultes · CDI']

  it('rend à un individu saisi les sélections de ses propres saisies', () => {
    const { resolution, cellules, labelsOf } = setup({
      demandees,
      cellules: [cellule({ individu: D84, combinaison: '16-17 ans · CDI' })],
    })
    const observedBySaisi = groupObservedSelections({ resolution, cellules })

    const observed = (individu: IndividuRef) =>
      labelsOf(listObservedSelections({ resolution, individu, observedBySaisi }))

    expect(observed(D84)).toEqual(['Jeunes · marginale', 'marginale · marginale'])
    // Le 13 n'a rien saisi : aucune sélection à calculer.
    expect(observed(D13)).toEqual([])
  })

  it('rend à un individu agrégé les sélections d’au moins un de ses enfants saisis', () => {
    const { resolution, cellules, labelsOf } = setup({
      demandees,
      cellules: [
        cellule({ individu: D84, combinaison: '16-17 ans · CDI' }),
        cellule({ individu: D13, combinaison: '26-44 ans · CDI' }),
      ],
    })
    const observedBySaisi = groupObservedSelections({ resolution, cellules })

    const observed = listObservedSelections({ resolution, individu: PACA, observedBySaisi })

    expect(labelsOf(observed)).toEqual([
      'Adultes · CDI',
      'Jeunes · marginale',
      'marginale · marginale',
    ])
  })

  it('compte aussi les enfants déjà calculés, par les séries qu’on en a gardées', () => {
    // Le lot de la France ne charge aucune saisie : PACA a été calculée au lot précédent.
    const { resolution, labelsOf, selectionOf } = setup({ demandees })
    resolution.seriesByIndividu.set(
      PACA.id,
      new Map([[selectionOf('Jeunes · marginale'), [POINT]]]),
    )

    const observed = listObservedSelections({
      resolution,
      individu: FRANCE,
      observedBySaisi: new Map(),
    })

    expect(labelsOf(observed)).toEqual(['Jeunes · marginale'])
  })
})
