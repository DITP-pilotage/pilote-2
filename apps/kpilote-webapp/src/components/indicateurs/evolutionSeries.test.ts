import { type ModaliteApiModel } from '@pilote/kpilote-shared/axe'
import { describe, expect, it } from 'vitest'

import { listEvolutionSeries } from '@/components/indicateurs/evolutionSeries'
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

const decomposition = {
  axe: operateur,
  value: buildDecomposition({ axes: [operateur], selection: new Map(), axeId: 'OPERATEUR' }),
}

describe('listEvolutionSeries', () => {
  it('sans décomposition, lit la sélection courante', () => {
    const selection = new Map([['OPERATEUR', 'OP-SFR']])

    const series = listEvolutionSeries({
      selection,
      modalites: ['OP-SFR'],
      decomposition: null,
      showEnsemble: true,
    })

    expect(series).toEqual([{ key: 'ensemble', modalites: ['OP-SFR'], selection }])
  })

  it('décomposé, ajoute une combinaison par modalité après l’ensemble', () => {
    const series = listEvolutionSeries({
      selection: new Map(),
      modalites: [],
      decomposition,
      showEnsemble: true,
    })

    expect(series.map((serie) => serie.modalites)).toEqual([[], ['OP-ORANGE'], ['OP-SFR']])
    expect(series.map((serie) => serie.selection.get('OPERATEUR'))).toEqual([
      undefined,
      'OP-ORANGE',
      'OP-SFR',
    ])
  })

  it('décomposé sans l’ensemble, ne garde que les modalités', () => {
    const series = listEvolutionSeries({
      selection: new Map(),
      modalites: [],
      decomposition,
      showEnsemble: false,
    })

    expect(series.map((serie) => serie.key)).toEqual(['OP-ORANGE', 'OP-SFR'])
  })
})
