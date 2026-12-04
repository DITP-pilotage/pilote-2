import { Temporal } from '@js-temporal/polyfill'
import { describe, expect, it } from 'vitest'

import {
  buildMonthAxis,
  buildMonthAxisLabels,
  buildMonthZoom,
  buildUniteTitle,
  buildValueAxis,
} from '@/components/indicateurs/monthlyChartOptions'
import { type Month } from '@/components/indicateurs/MonthlySeries'
import { type ChartTokens } from '@/lib/charts/chartTheme'

const monthsFrom = ({ start, count }: { start: string; count: number }): Month[] =>
  Array.from({ length: count }, (_, index) => {
    const bucket = Temporal.PlainDate.from(start).add({ months: index })
    return { bucket, key: bucket.toString() }
  })

const tokens: ChartTokens = {
  fontFamily: 'Marianne',
  text: 'text',
  textMuted: 'text-muted',
  textSubtle: 'text-subtle',
  surface: 'surface',
  border: 'border',
  borderStrong: 'border-strong',
  borderSubtle: 'border-subtle',
  primary: 'primary',
  series: ['chart-1', 'chart-2'],
}

describe('buildMonthAxisLabels', () => {
  it("n'écrit l'année que sur le premier repère et là où elle change", () => {
    const labels = buildMonthAxisLabels(monthsFrom({ start: '2024-01-01', count: 13 }))

    // Un repère sur trois est affiché : janvier, avril, juillet, octobre, janvier.
    expect([labels[0], labels[3], labels[6], labels[9], labels[12]]).toEqual([
      'janv. 24',
      'avr.',
      'juil.',
      'oct.',
      'janv. 25',
    ])
  })

  it("écrit l'année au changement d'année même quand janvier n'est pas un repère", () => {
    const labels = buildMonthAxisLabels(monthsFrom({ start: '2024-11-01', count: 7 }))

    expect([labels[0], labels[3], labels[6]]).toEqual(['nov. 24', 'févr. 25', 'mai'])
  })
})

describe('buildMonthAxis', () => {
  it("garde les libellés complets pour l'infobulle et affiche un repère sur trois", () => {
    const axis = buildMonthAxis(monthsFrom({ start: '2024-01-01', count: 4 }))

    expect(axis.data).toEqual(['janv. 24', 'févr. 24', 'mars 24', 'avr. 24'])
    expect(axis.axisLabel.interval).toBe(2)
    expect(axis.axisLabel.formatter('avr. 24')).toBe('avr.')
    expect(axis.axisLabel.formatter('janv. 24')).toBe('janv. 24')
  })
})

describe('buildValueAxis', () => {
  it("resserre l'axe sur les données et n'écrit pas l'unité sur les graduations", () => {
    const axis = buildValueAxis()

    expect(axis.scale).toBe(true)
    expect(axis.splitNumber).toBe(4)
    expect(axis.axisLabel.formatter(84.6)).toBe('84,6')
  })
})

describe('buildUniteTitle', () => {
  it("écrit l'unité une fois, en titre du graphique", () => {
    const title = buildUniteTitle({
      unite: { code: 'ETP', libelle: 'Équivalent temps plein', abbreviation: 'ETP' },
      top: 0,
    })

    expect(title).toEqual({ text: 'ETP', left: 8, top: 0 })
  })

  it("n'écrit rien sans abréviation d'unité", () => {
    expect(buildUniteTitle({ unite: null, top: 0 })).toBeUndefined()
  })
})

describe('buildMonthZoom', () => {
  it('ouvre le curseur sur la fenêtre par défaut, sans miniature des données', () => {
    const [inside, slider] = buildMonthZoom({
      defaultWindow: { startIndex: 5, endIndex: 17 },
      tokens,
    })

    expect(inside).toEqual({ type: 'inside', startValue: 5, endValue: 17 })
    expect(slider).toMatchObject({
      type: 'slider',
      startValue: 5,
      endValue: 17,
      showDataShadow: false,
      fillerColor: 'border-strong',
    })
  })
})
