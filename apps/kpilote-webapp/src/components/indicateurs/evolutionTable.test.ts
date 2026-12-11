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

const ensembleSerie = { key: 'ensemble', modalites: [], selection: new Map<string, string>() }
const orangeSerie = {
  key: 'OP-ORANGE',
  modalites: ['OP-ORANGE'],
  selection: new Map([['OPERATEUR', 'OP-ORANGE']]),
}

describe('buildEvolutionLignes', () => {
  it('range les modalités sous l’ensemble : sans mois, une flèche, l’ensemble en gras', () => {
    const lignes = buildEvolutionLignes({
      series: [
        { serie: ensembleSerie, monthly: monthlyOf([{ date: '2025-12-01', valeur: 10 }]) },
        { serie: orangeSerie, monthly: monthlyOf([{ date: '2025-12-01', valeur: 4 }]) },
      ],
      axes: [operateur],
      unite: null,
      hasObjectif: false,
      nombreColonnes: 4,
    })

    const [ensemble, orange] = lignes
    expect(textsOf(lignes).slice(0, 2)).toEqual([
      ['12/2025', 'Ensemble', '10', '-'],
      ['', 'Orange', '4', '-'],
    ])
    expect(ensemble?.cellules.map((cellule) => cellule.tone)).toEqual([
      'STRONG',
      'STRONG',
      'STRONG',
      'MUTED',
    ])
    expect(orange?.cellules[1]?.marker?.label).toBe("Modalité de l'ensemble")
    expect(orange?.cellules.some((cellule) => cellule.tone === 'STRONG')).toBe(false)
  })

  it('garde le mois d’une modalité quand l’ensemble n’a pas de ligne ce mois-là', () => {
    const lignes = buildEvolutionLignes({
      series: [
        { serie: ensembleSerie, monthly: monthlyOf([{ date: '2025-12-01', valeur: 10 }]) },
        { serie: orangeSerie, monthly: monthlyOf([{ date: '2025-11-01', valeur: 4 }]) },
      ],
      axes: [operateur],
      unite: null,
      hasObjectif: false,
      nombreColonnes: 4,
    })

    expect(textsOf(lignes)[1]).toEqual(['11/2025', 'Orange', '4', '-'])
    expect(lignes[1]?.cellules[1]?.marker).toBeNull()
  })

  it('sans modalité, l’ensemble seul n’est pas en gras', () => {
    const lignes = buildEvolutionLignes({
      series: [{ serie: ensembleSerie, monthly: monthlyOf([{ date: '2025-12-01', valeur: 10 }]) }],
      axes: [],
      unite: null,
      hasObjectif: false,
      nombreColonnes: 3,
    })

    expect(lignes[0]?.cellules.some((cellule) => cellule.tone === 'STRONG')).toBe(false)
  })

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

  it('sans aucune valeur, ne renvoie pas de ligne : la grille affiche son message', () => {
    const lignes = buildEvolutionLignes({
      series: [
        { serie: { key: 'ensemble', modalites: [], selection: new Map() }, monthly: monthlyOf([]) },
      ],
      axes: [],
      unite: null,
      hasObjectif: false,
      nombreColonnes: 3,
    })

    expect(lignes).toEqual([])
  })
})
