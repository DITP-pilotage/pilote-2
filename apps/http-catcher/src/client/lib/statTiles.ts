import { formatCount, formatShare } from '@/client/lib/format'
import type { Stats, StatsBucket } from '@/shared/stats'

/** Teinte d'un chiffre clé : celle de sa série dans le graphique de débit, quand il en a une. */
export type StatTileColor = 'primary' | 'series-1' | 'series-2' | 'error'
export type StatTileTone = 'default' | 'alert'

export type StatTileView = {
  key: 'requests' | 'events' | 'pageViews' | 'duplicates'
  label: string
  value: string
  hint: string
  /** La même mesure, tranche par tranche. */
  sparkline: number[]
  color: StatTileColor
  tone: StatTileTone
}

const EMPTY_VALUE = '-'

const shareHint = ({ part, total }: { part: number; total: number }): string =>
  total === 0 ? 'Aucune requête sur la fenêtre' : `${formatShare({ part, total })} des requêtes`

const duplicatesHint = (duplicates: number): string =>
  duplicates === 0 ? 'Aucun envoi en double' : 'Envois identiques reçus en moins d’une seconde'

const totalOf = (bucket: StatsBucket): number => bucket.events + bucket.pageViews + bucket.others

const TILE_FRAMES: ReadonlyArray<Pick<StatTileView, 'key' | 'label' | 'color'>> = [
  { key: 'requests', label: 'Requêtes', color: 'primary' },
  { key: 'events', label: 'Événements', color: 'series-1' },
  { key: 'pageViews', label: 'Pages vues', color: 'series-2' },
  { key: 'duplicates', label: 'Doublons', color: 'error' },
]

const measureOf = ({
  stats,
  key,
}: {
  stats: Stats
  key: StatTileView['key']
}): Pick<StatTileView, 'value' | 'hint' | 'sparkline' | 'tone'> => {
  const { totals, buckets } = stats

  switch (key) {
    case 'requests':
      return {
        value: formatCount(totals.requests),
        hint: `${formatCount(stats.lastMinute)} sur la dernière minute`,
        sparkline: buckets.map(totalOf),
        tone: 'default',
      }
    case 'events':
      return {
        value: formatCount(totals.events),
        hint: shareHint({ part: totals.events, total: totals.requests }),
        sparkline: buckets.map((bucket) => bucket.events),
        tone: 'default',
      }
    case 'pageViews':
      return {
        value: formatCount(totals.pageViews),
        hint: shareHint({ part: totals.pageViews, total: totals.requests }),
        sparkline: buckets.map((bucket) => bucket.pageViews),
        tone: 'default',
      }
    case 'duplicates':
      return {
        value: formatCount(totals.duplicates),
        hint: duplicatesHint(totals.duplicates),
        sparkline: buckets.map((bucket) => bucket.duplicates),
        tone: totals.duplicates === 0 ? 'default' : 'alert',
      }
  }
}

/** Les quatre chiffres clés de la fenêtre. Sans chiffres lus, les cadres restent, vides. */
export const buildStatTiles = (stats: Stats | undefined): StatTileView[] =>
  TILE_FRAMES.map((frame) => {
    if (stats === undefined) {
      return { ...frame, value: EMPTY_VALUE, hint: '', sparkline: [], tone: 'default' }
    }
    return { ...frame, ...measureOf({ stats, key: frame.key }) }
  })
