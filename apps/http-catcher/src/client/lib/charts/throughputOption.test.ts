import type { ChartTokens } from '@/client/lib/charts/chartTheme'
import { buildThroughputOption } from '@/client/lib/charts/throughputOption'
import type { Stats, StatsBucket } from '@/shared/stats'

const tokens: ChartTokens = {
  fontFamily: 'Marianne, sans-serif',
  text: 'text',
  textMuted: 'text-muted',
  textSubtle: 'text-subtle',
  surface: 'surface',
  border: 'border',
  borderStrong: 'border-strong',
  borderSubtle: 'border-subtle',
  primary: 'primary',
  series: ['chart-1', 'chart-2', 'chart-3'],
}

const buildBucket = (overrides: Partial<StatsBucket> & { start: string }): StatsBucket => ({
  events: 0,
  pageViews: 0,
  others: 0,
  duplicates: 0,
  ...overrides,
})

const buildStats = (buckets: StatsBucket[]): Stats => ({
  window: '5m',
  bucketSeconds: 5,
  from: '2026-12-21T12:00:00.000Z',
  to: '2026-12-21T12:00:12.000Z',
  totals: { requests: 0, events: 0, pageViews: 0, others: 0, duplicates: 0 },
  lastMinute: 0,
  buckets,
  topActions: [],
  sources: [],
  truncated: false,
})

const stats = buildStats([
  buildBucket({ start: '2026-12-21T12:00:00.000Z', events: 2, pageViews: 1 }),
  buildBucket({ start: '2026-12-21T12:00:05.000Z', others: 3 }),
])

describe('buildThroughputOption', () => {
  it("empile une série par type, dans l'ordre fixe des teintes", () => {
    const { series } = buildThroughputOption({ stats, tokens, selectedRange: null })

    expect(series.map((entry) => [entry.name, entry.stack, entry.itemStyle.color])).toEqual([
      ['Événements', 'requests', 'chart-1'],
      ['Pages vues', 'requests', 'chart-2'],
      ['Autres requêtes', 'requests', 'chart-3'],
    ])
    expect(series.map((entry) => entry.data.map((point) => point.value))).toEqual([
      [2, 0],
      [1, 0],
      [0, 3],
    ])
  })

  it("étiquette chaque tranche par l'heure de son début", () => {
    const { xAxis } = buildThroughputOption({ stats, tokens, selectedRange: null })

    expect(xAxis.data).toHaveLength(2)
    expect(xAxis.data[1]).toMatch(/^\d{2}:\d{2}:05$/)
  })

  it('garde toutes les tranches pleines sans sélection', () => {
    const { series } = buildThroughputOption({ stats, tokens, selectedRange: null })

    expect(series[0]?.data.map((point) => point.itemStyle.opacity)).toEqual([1, 1])
  })

  it('estompe les tranches hors de la tranche sélectionnée', () => {
    const selectedRange = { from: '2026-12-21T12:00:05.000Z', to: '2026-12-21T12:00:10.000Z' }

    const { series } = buildThroughputOption({ stats, tokens, selectedRange })

    expect(series[2]?.data.map((point) => point.itemStyle.opacity)).toEqual([0.3, 1])
  })
})
