import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'
import { describe, expect, it } from 'vitest'

import { type IndividuRef } from '@/individu/individuRef'
import { planResolution, type ResolutionStep } from '@/valeurAvancement/planResolution'
import { buildResolution } from '@/valeurAvancement/resolution'

// Ces tests documentent le plan des lots sur une hiérarchie à trois étages :
//
//   France
//   ├── PACA
//   │   ├── 84
//   │   └── 13
//   └── Bretagne
//       ├── 29
//       └── 35
//
// Sauf mention contraire, le pays et les régions se calculent à partir de leurs enfants
// (SUM), et les départements sont saisis.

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
const BRETAGNE = individu({ nom: 'Bretagne', referentielId: REF_REGION })
const D84 = individu({ nom: '84', referentielId: REF_DEPARTEMENT })
const D13 = individu({ nom: '13', referentielId: REF_DEPARTEMENT })
const D29 = individu({ nom: '29', referentielId: REF_DEPARTEMENT })
const D35 = individu({ nom: '35', referentielId: REF_DEPARTEMENT })

const enfantsByParent = new Map([
  [FRANCE.id, [PACA, BRETAGNE]],
  [PACA.id, [D84, D13]],
  [BRETAGNE.id, [D29, D35]],
])

// Un lot, avec le nom de ses individus.
type StepNames = Record<keyof ResolutionStep, string[]>

const namesOf = (individus: ReadonlyArray<IndividuRef>): string[] =>
  individus.map(({ publicId }) => publicId)

const planOf = ({
  cibles,
  fonctionRegion = 'SUM',
}: {
  cibles: ReadonlyArray<IndividuRef>
  fonctionRegion?: FonctionAgregation
}): StepNames[] => {
  const resolution = buildResolution({
    indicateurId: 'indicateur',
    individusCibles: cibles,
    dateTrunc: 'month',
    selections: [new Map()],
    window: { type: 'ALL' },
    metadata: {
      hierarchy: {
        enfantsByParent,
        fonctionAgregationByReferentiel: new Map<string, FonctionAgregation>([
          [REF_PAYS, 'SUM'],
          [REF_REGION, fonctionRegion],
        ]),
      },
      axes: { declarations: [], modalites: [] },
      emptyCombinaisonId: 'combinaison-vide',
    },
  })
  return planResolution({ resolution, individusCibles: cibles }).map((step) => ({
    saisis: namesOf(step.saisis),
    resolved: namesOf(step.resolved),
    kept: namesOf(step.kept),
    forgotten: namesOf(step.forgotten),
  }))
}

describe.concurrent('planResolution', () => {
  it('calcule un individu agrégé fratrie par fratrie, de bas en haut', () => {
    expect(planOf({ cibles: [FRANCE] })).toEqual([
      // Charge les saisies du 84 et du 13, calcule PACA.
      { saisis: ['84', '13'], resolved: [], kept: ['PACA'], forgotten: [] },
      // Charge les saisies du 29 et du 35, calcule la Bretagne.
      { saisis: ['29', '35'], resolved: [], kept: ['Bretagne'], forgotten: [] },
      // Ne charge rien : calcule la France à partir des deux régions, puis les oublie.
      {
        saisis: [],
        resolved: ['PACA', 'Bretagne'],
        kept: ['France'],
        forgotten: ['PACA', 'Bretagne'],
      },
    ])
  })

  it('n’oublie pas un individu agrégé qui est aussi demandé', () => {
    const [, , france] = planOf({ cibles: [FRANCE, PACA] })

    expect(france).toEqual({
      saisis: [],
      resolved: ['PACA', 'Bretagne'],
      kept: ['France'],
      forgotten: ['Bretagne'],
    })
  })

  it('ne planifie qu’une fois un individu demandé avec son parent', () => {
    const plan = planOf({ cibles: [PACA, FRANCE] })

    expect(plan.map((step) => step.kept)).toEqual([['PACA'], ['Bretagne'], ['France']])
  })

  it('garde la série d’un enfant saisi demandé, dans le lot de son parent', () => {
    expect(planOf({ cibles: [FRANCE, D84] })).toEqual([
      // Le 84 est chargé pour PACA : sa série est gardée au passage, sans lot à lui.
      { saisis: ['84', '13'], resolved: [], kept: ['PACA', '84'], forgotten: [] },
      { saisis: ['29', '35'], resolved: [], kept: ['Bretagne'], forgotten: [] },
      {
        saisis: [],
        resolved: ['PACA', 'Bretagne'],
        kept: ['France'],
        forgotten: ['PACA', 'Bretagne'],
      },
    ])
  })

  it('ne descend pas sous un individu dont le référentiel ne se calcule pas', () => {
    // Les régions sont saisies : la France se calcule à partir de leurs saisies, et les
    // départements ne sont jamais chargés.
    expect(planOf({ cibles: [FRANCE], fonctionRegion: 'NONE' })).toEqual([
      { saisis: ['PACA', 'Bretagne'], resolved: [], kept: ['France'], forgotten: [] },
    ])
  })

  it('charge un individu saisi demandé seul, sans son parent ni ses voisins', () => {
    expect(planOf({ cibles: [D84] })).toEqual([
      { saisis: ['84'], resolved: [], kept: ['84'], forgotten: [] },
    ])
  })

  it('charge un individu agrégé demandé seul avec sa fratrie, sans remonter', () => {
    expect(planOf({ cibles: [PACA] })).toEqual([
      { saisis: ['84', '13'], resolved: [], kept: ['PACA'], forgotten: [] },
    ])
  })

  it('charge les individus saisis demandés par paquets de 50', () => {
    const cibles = Array.from({ length: 120 }, (_, index) =>
      individu({ nom: `commune-${index}`, referentielId: 'commune' }),
    )

    const plan = planOf({ cibles })

    expect(plan.map((step) => step.saisis.length)).toEqual([50, 50, 20])
    expect(plan.map((step) => step.kept.length)).toEqual([50, 50, 20])
  })

  it('ne planifie rien sans individu demandé', () => {
    expect(planOf({ cibles: [] })).toEqual([])
  })
})
