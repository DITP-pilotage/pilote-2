import { buildStats, type StatRow, windowStart } from '@/shared/stats'

const NOW = new Date('2026-12-21T12:00:07.000Z')

const buildRow = ({
  at,
  source = 'ppg',
  kind = 'matomo-event',
  category = 'assistant_ia',
  action = 'ouvrir',
  isDuplicate = false,
}: Partial<Omit<StatRow, 'receivedAt'>> & { at: string }): StatRow => ({
  receivedAt: `2026-12-21T${at}Z`,
  source,
  kind,
  category: kind === 'matomo-event' ? category : null,
  action: kind === 'matomo-event' ? action : null,
  isDuplicate,
})

const statsOf = (rows: StatRow[]) =>
  buildStats({ rows, timeWindow: '5m', now: NOW, truncated: false })

describe('windowStart', () => {
  it('cale le début de la fenêtre sur un multiple de la tranche', () => {
    expect(windowStart({ timeWindow: '5m', now: NOW }).toISOString()).toBe(
      '2026-12-21T11:55:10.000Z',
    )
  })

  it('couvre vingt-quatre heures par tranches de quinze minutes', () => {
    expect(windowStart({ timeWindow: '24h', now: NOW }).toISOString()).toBe(
      '2026-12-20T12:15:00.000Z',
    )
  })
})

describe('buildStats', () => {
  it('rend une fenêtre vide tranche par tranche quand rien n’est arrivé', () => {
    const stats = statsOf([])

    expect(stats).toMatchObject({
      window: '5m',
      bucketSeconds: 5,
      from: '2026-12-21T11:55:10.000Z',
      to: '2026-12-21T12:00:07.000Z',
      totals: { requests: 0, events: 0, pageViews: 0, others: 0, duplicates: 0 },
      lastMinute: 0,
      topActions: [],
      sources: [],
      truncated: false,
    })
    expect(stats.buckets).toHaveLength(60)
    expect(stats.buckets[0]).toEqual({
      start: '2026-12-21T11:55:10.000Z',
      events: 0,
      pageViews: 0,
      others: 0,
      duplicates: 0,
    })
    expect(stats.buckets.at(-1)?.start).toBe('2026-12-21T12:00:05.000Z')
  })

  it('compte les requêtes par type et les doublons', () => {
    const stats = statsOf([
      buildRow({ at: '12:00:06.000' }),
      buildRow({ at: '12:00:06.200', isDuplicate: true }),
      buildRow({ at: '12:00:01.000', kind: 'matomo-page-view' }),
      buildRow({ at: '11:58:00.000', kind: 'raw' }),
    ])

    expect(stats.totals).toEqual({
      requests: 4,
      events: 2,
      pageViews: 1,
      others: 1,
      duplicates: 1,
    })
  })

  it('range chaque requête dans la tranche de son heure de réception', () => {
    const stats = statsOf([
      buildRow({ at: '12:00:06.000' }),
      buildRow({ at: '12:00:05.000', kind: 'matomo-page-view', isDuplicate: true }),
      buildRow({ at: '11:55:14.999', kind: 'raw' }),
    ])

    expect(stats.buckets.at(-1)).toEqual({
      start: '2026-12-21T12:00:05.000Z',
      events: 1,
      pageViews: 1,
      others: 0,
      duplicates: 1,
    })
    expect(stats.buckets[0]).toMatchObject({ events: 0, pageViews: 0, others: 1 })
  })

  it('ignore une requête reçue avant le début de la fenêtre', () => {
    const stats = statsOf([buildRow({ at: '11:55:09.999' })])

    expect(stats.totals.requests).toBe(0)
  })

  it('compte à part les requêtes de la dernière minute', () => {
    const stats = statsOf([
      buildRow({ at: '12:00:06.000' }),
      buildRow({ at: '11:59:07.001' }),
      buildRow({ at: '11:59:07.000' }),
    ])

    expect(stats.lastMinute).toBe(2)
  })

  it('classe les couples catégorie et action des événements du plus fréquent au moins fréquent', () => {
    const stats = statsOf([
      buildRow({ at: '12:00:01.000', category: 'indicateur', action: 'open' }),
      buildRow({ at: '12:00:02.000' }),
      buildRow({ at: '12:00:03.000' }),
      buildRow({ at: '12:00:04.000', kind: 'matomo-page-view' }),
    ])

    expect(stats.topActions).toEqual([
      { category: 'assistant_ia', action: 'ouvrir', count: 2 },
      { category: 'indicateur', action: 'open', count: 1 },
    ])
  })

  it('ne garde que les huit couples les plus fréquents', () => {
    const rows = Array.from({ length: 9 }, (_unused, index) =>
      buildRow({ at: '12:00:01.000', action: `action-${index}` }),
    )

    expect(statsOf(rows).topActions).toHaveLength(8)
  })

  it('départage deux couples à égalité par ordre alphabétique', () => {
    const stats = statsOf([
      buildRow({ at: '12:00:01.000', action: 'ouvrir' }),
      buildRow({ at: '12:00:01.000', action: 'fermer' }),
    ])

    expect(stats.topActions.map((entry) => entry.action)).toEqual(['fermer', 'ouvrir'])
  })

  it('classe les sources de la plus active à la moins active', () => {
    const stats = statsOf([
      buildRow({ at: '12:00:01.000', source: 'kpilote' }),
      buildRow({ at: '12:00:02.000', source: 'ppg' }),
      buildRow({ at: '12:00:03.000', source: 'ppg' }),
    ])

    expect(stats.sources).toEqual([
      { source: 'ppg', count: 2 },
      { source: 'kpilote', count: 1 },
    ])
  })

  it('signale des chiffres partiels', () => {
    expect(buildStats({ rows: [], timeWindow: '1h', now: NOW, truncated: true })).toMatchObject({
      window: '1h',
      bucketSeconds: 60,
      truncated: true,
    })
  })
})
