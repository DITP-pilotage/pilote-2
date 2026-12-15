import { sumBy } from 'es-toolkit'
import { describe, expect, it } from 'vitest'

import { buildDonutArcs, MIN_ARC_LENGTH } from './donutArcs'

const CIRCUMFERENCE = 100

const segmentsOf = (values: ReadonlyArray<number>) =>
  values.map((value, index) => ({ key: `part-${index}`, value, className: '' }))

describe.concurrent('buildDonutArcs', () => {
  it('partage le périmètre au prorata des valeurs, bout à bout', () => {
    const arcs = buildDonutArcs({ segments: segmentsOf([1, 3]), circumference: CIRCUMFERENCE })

    expect(arcs.map((arc) => [arc.length, arc.start])).toEqual([
      [25, 0],
      [75, 25],
    ])
  })

  it('garde une longueur minimale aux petites parts, sans dépasser le périmètre', () => {
    const arcs = buildDonutArcs({ segments: segmentsOf([1, 999]), circumference: CIRCUMFERENCE })

    expect(arcs[0]?.length).toBe(MIN_ARC_LENGTH)
    expect(sumBy(arcs, (arc) => arc.length)).toBeCloseTo(CIRCUMFERENCE)
    expect(arcs[1]?.start).toBe(MIN_ARC_LENGTH)
  })

  it('laisse une part vide à zéro', () => {
    const arcs = buildDonutArcs({ segments: segmentsOf([0, 4]), circumference: CIRCUMFERENCE })

    expect(arcs.map((arc) => arc.length)).toEqual([0, 100])
  })

  it('ne dessine rien sans valeur', () => {
    expect(buildDonutArcs({ segments: segmentsOf([0, 0]), circumference: CIRCUMFERENCE })).toEqual(
      [],
    )
  })
})
