import { Temporal } from '@js-temporal/polyfill'
import { describe, expect, it } from 'vitest'

import { buildMonthlyMultiSeries, buildMonthlySeries } from './MonthlySeries'

const month = (iso: string): Temporal.PlainDate => Temporal.PlainDate.from(iso)

describe('buildMonthlyMultiSeries', () => {
  it('aligne les séries sur un même axe des mois, couvrant toutes leurs valeurs', () => {
    const multi = buildMonthlyMultiSeries({
      series: [
        { key: 'ORANGE', name: 'Orange', valeurs: [{ date: '2026-01-15', valeur: 1 }] },
        {
          key: 'SFR',
          name: 'SFR',
          valeurs: [
            { date: '2026-02-03', valeur: 2 },
            { date: '2026-03-20', valeur: 3 },
          ],
        },
      ],
      range: { start: month('2026-02-01'), end: month('2026-03-01') },
    })
    expect(multi.months.map((month) => month.key)).toEqual([
      '2026-01-01',
      '2026-02-01',
      '2026-03-01',
    ])
    expect(multi.series).toEqual([
      { key: 'ORANGE', name: 'Orange', values: [1, null, null] },
      { key: 'SFR', name: 'SFR', values: [null, 2, 3] },
    ])
    expect(multi.zoom).toEqual({ startIndex: 1, endIndex: 2 })
  })

  it('écarte une série sans valeur', () => {
    const multi = buildMonthlyMultiSeries({
      series: [
        { key: 'ORANGE', name: 'Orange', valeurs: [{ date: '2026-01-15', valeur: 1 }] },
        { key: 'SFR', name: 'SFR', valeurs: [] },
      ],
      range: { start: month('2026-01-01'), end: month('2026-01-01') },
    })
    expect(multi.series.map((serie) => serie.key)).toEqual(['ORANGE'])
  })
})

describe('buildMonthlySeries', () => {
  it('étend l’axe des mois à la plage demandée avant la première valeur, et cadre le zoom dessus', () => {
    const series = buildMonthlySeries({
      valeurs: [{ date: '2026-03-10', valeur: 3 }],
      tauxProgression: [],
      range: { start: month('2026-01-01'), end: month('2026-03-01') },
    })

    expect(series.months.map((candidate) => candidate.key)).toEqual([
      '2026-01-01',
      '2026-02-01',
      '2026-03-01',
    ])
    expect(series.values).toEqual([null, null, 3])
    expect(series.zoom).toEqual({ startIndex: 0, endIndex: 2 })
  })

  it('garde sur l’axe les valeurs hors de la plage : le curseur peut y revenir', () => {
    const series = buildMonthlySeries({
      valeurs: [
        { date: '2025-12-01', valeur: 1 },
        { date: '2026-03-01', valeur: 3 },
      ],
      tauxProgression: [],
      range: { start: month('2026-02-01'), end: month('2026-03-01') },
    })

    expect(series.months).toHaveLength(4)
    expect(series.zoom).toEqual({ startIndex: 2, endIndex: 3 })
  })
})
