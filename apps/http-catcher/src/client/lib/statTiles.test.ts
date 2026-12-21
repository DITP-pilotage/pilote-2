import { buildStatTiles } from '@/client/lib/statTiles'
import type { Stats } from '@/shared/stats'

const withPlainSpaces = (text: string): string => text.replaceAll(/\s/g, ' ')

const buildStats = (overrides: Partial<Stats> = {}): Stats => ({
  window: '5m',
  bucketSeconds: 5,
  from: '2026-12-21T12:00:00.000Z',
  to: '2026-12-21T12:00:12.000Z',
  totals: { requests: 4, events: 2, pageViews: 1, others: 1, duplicates: 0 },
  lastMinute: 3,
  buckets: [
    { start: '2026-12-21T12:00:00.000Z', events: 2, pageViews: 0, others: 1, duplicates: 0 },
    { start: '2026-12-21T12:00:05.000Z', events: 0, pageViews: 1, others: 0, duplicates: 0 },
  ],
  topActions: [],
  sources: [],
  truncated: false,
  ...overrides,
})

const tileOf = ({ stats, key }: { stats: Stats | undefined; key: string }) =>
  buildStatTiles(stats).find((tile) => tile.key === key)

describe('buildStatTiles', () => {
  it('rend quatre chiffres clés, dans un ordre fixe', () => {
    expect(buildStatTiles(buildStats()).map((tile) => tile.label)).toEqual([
      'Requêtes',
      'Événements',
      'Pages vues',
      'Doublons',
    ])
  })

  it('donne le total des requêtes, son allure et le débit de la dernière minute', () => {
    expect(tileOf({ stats: buildStats(), key: 'requests' })).toMatchObject({
      value: '4',
      hint: '3 sur la dernière minute',
      sparkline: [3, 1],
    })
  })

  it('donne la part des événements dans les requêtes', () => {
    const tile = tileOf({ stats: buildStats(), key: 'events' })

    expect(tile).toMatchObject({ value: '2', sparkline: [2, 0] })
    expect(withPlainSpaces(tile?.hint ?? '')).toBe('50 % des requêtes')
  })

  it('le dit quand la fenêtre est vide', () => {
    const stats = buildStats({
      totals: { requests: 0, events: 0, pageViews: 0, others: 0, duplicates: 0 },
    })

    expect(tileOf({ stats, key: 'pageViews' })?.hint).toBe('Aucune requête sur la fenêtre')
  })

  it('reste neutre sans doublon', () => {
    expect(tileOf({ stats: buildStats(), key: 'duplicates' })).toMatchObject({
      value: '0',
      hint: 'Aucun envoi en double',
      tone: 'default',
    })
  })

  it('alerte dès le premier doublon', () => {
    const stats = buildStats({
      totals: { requests: 4, events: 2, pageViews: 1, others: 1, duplicates: 1 },
    })

    expect(tileOf({ stats, key: 'duplicates' })).toMatchObject({
      value: '1',
      hint: 'Envois identiques reçus en moins d’une seconde',
      tone: 'alert',
    })
  })

  it('affiche un tiret tant que les chiffres ne sont pas lus', () => {
    expect(
      buildStatTiles(undefined).map((tile) => [tile.value, tile.hint, tile.sparkline]),
    ).toEqual([
      ['-', '', []],
      ['-', '', []],
      ['-', '', []],
      ['-', '', []],
    ])
  })
})
