import { Temporal } from '@js-temporal/polyfill'
import { type ModaliteApiModel } from '@pilote/kpilote-shared/axe'
import { describe, expect, it } from 'vitest'

import {
  buildEvolutionLignes,
  listEvolutionColonnes,
  listEvolutionTableAxes,
  MIN_EVOLUTION_LIGNES,
} from '@/components/indicateurs/evolutionTable'
import { buildMonthlySeries } from '@/components/indicateurs/MonthlySeries'
import { buildDecomposition } from '@/lib/axes/decomposition'
import { type AxeWithModalites } from '@/lib/axes/selection'

const modalite = (id: string, nom: string): ModaliteApiModel => ({
  id,
  nom,
  niveau: 1,
  parent: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

const operateur: AxeWithModalites = {
  id: 'OPERATEUR',
  nom: 'Opérateur',
  modalites: [modalite('OP-ORANGE', 'Orange'), modalite('OP-SFR', 'SFR')],
}

const ALL_MONTHS = {
  start: Temporal.PlainDate.from('2020-01-01'),
  end: Temporal.PlainDate.from('2030-12-01'),
}

const monthlyOf = (valeurs: ReadonlyArray<{ date: string; valeur: number }>) =>
  buildMonthlySeries({ valeurs, tauxProgression: [], range: ALL_MONTHS })

const textsOf = (lignes: ReturnType<typeof buildEvolutionLignes>) =>
  lignes.map((ligne) => ligne.cellules.map((cellule) => cellule.text))

describe('listEvolutionTableAxes', () => {
  it('ne donne de colonne aux axes que décomposés', () => {
    const decomposition = {
      axe: operateur,
      value: buildDecomposition({ axes: [operateur], selection: new Map(), axeId: 'OPERATEUR' }),
    }

    expect(listEvolutionTableAxes({ axes: [operateur], decomposition: null })).toEqual([])
    expect(listEvolutionTableAxes({ axes: [operateur], decomposition })).toEqual([operateur])
  })
})

describe('listEvolutionColonnes', () => {
  it('place une colonne par axe entre le mois et la valeur', () => {
    const colonnes = listEvolutionColonnes({ axes: [operateur], hasObjectif: false })

    expect(colonnes.map((colonne) => colonne.label)).toEqual([
      'Mois',
      'Opérateur',
      'Valeur',
      'Variation',
    ])
  })
})

describe('buildEvolutionLignes', () => {
  it('va du mois le plus récent au plus ancien, la variation depuis la valeur connue précédente', () => {
    const lignes = buildEvolutionLignes({
      series: [
        {
          serie: { key: 'ensemble', modalites: [], selection: new Map() },
          monthly: monthlyOf([
            { date: '2024-12-01', valeur: 10 },
            { date: '2025-12-01', valeur: 12 },
          ]),
        },
      ],
      axes: [],
      range: ALL_MONTHS,
      unite: null,
      hasObjectif: false,
      nombreColonnes: 3,
    })

    expect(textsOf(lignes).slice(0, 2)).toEqual([
      ['12/2025', '12', '+2'],
      ['12/2024', '10', '-'],
    ])
  })

  it('complète avec des lignes vides jusqu’à remplir la hauteur du graphique', () => {
    const lignes = buildEvolutionLignes({
      series: [
        {
          serie: { key: 'ensemble', modalites: [], selection: new Map() },
          monthly: monthlyOf([{ date: '2025-12-01', valeur: 12 }]),
        },
      ],
      axes: [],
      range: ALL_MONTHS,
      unite: null,
      hasObjectif: false,
      nombreColonnes: 3,
    })

    expect(lignes).toHaveLength(MIN_EVOLUTION_LIGNES)
    expect(textsOf(lignes).at(-1)).toEqual(['', '', ''])
  })

  it('range les combinaisons d’un même mois dans l’ordre des séries', () => {
    const lignes = buildEvolutionLignes({
      series: [
        {
          serie: {
            key: 'OP-ORANGE',
            modalites: ['OP-ORANGE'],
            selection: new Map([['OPERATEUR', 'OP-ORANGE']]),
          },
          monthly: monthlyOf([{ date: '2025-12-01', valeur: 5 }]),
        },
        {
          serie: {
            key: 'OP-SFR',
            modalites: ['OP-SFR'],
            selection: new Map([['OPERATEUR', 'OP-SFR']]),
          },
          monthly: monthlyOf([
            { date: '2025-11-01', valeur: 3 },
            { date: '2025-12-01', valeur: 4 },
          ]),
        },
      ],
      axes: [operateur],
      range: ALL_MONTHS,
      unite: null,
      hasObjectif: false,
      nombreColonnes: 4,
    })

    expect(textsOf(lignes).slice(0, 3)).toEqual([
      ['12/2025', 'Orange', '5', '-'],
      ['12/2025', 'SFR', '4', '+1'],
      ['11/2025', 'SFR', '3', '-'],
    ])
  })

  it('ne garde que les mois de la période, la variation venant d’une valeur antérieure', () => {
    const lignes = buildEvolutionLignes({
      series: [
        {
          serie: { key: 'ensemble', modalites: [], selection: new Map() },
          monthly: monthlyOf([
            { date: '2024-12-01', valeur: 10 },
            { date: '2025-12-01', valeur: 12 },
          ]),
        },
      ],
      axes: [],
      range: {
        start: Temporal.PlainDate.from('2025-01-01'),
        end: Temporal.PlainDate.from('2025-12-01'),
      },
      unite: null,
      hasObjectif: false,
      nombreColonnes: 3,
    })

    expect(textsOf(lignes)[0]).toEqual(['12/2025', '12', '+2'])
    expect(textsOf(lignes).filter((texts) => texts[0] === '12/2024')).toEqual([])
  })

  it('sans aucune valeur, ne renvoie pas de ligne : la grille affiche son message', () => {
    const lignes = buildEvolutionLignes({
      series: [
        { serie: { key: 'ensemble', modalites: [], selection: new Map() }, monthly: monthlyOf([]) },
      ],
      axes: [],
      range: ALL_MONTHS,
      unite: null,
      hasObjectif: false,
      nombreColonnes: 3,
    })

    expect(lignes).toEqual([])
  })
})
