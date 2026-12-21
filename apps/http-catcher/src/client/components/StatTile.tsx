import { Sparkline } from '@/client/components/Sparkline'
import type { StatTileTone } from '@/client/lib/statTiles'

const VALUE_CLASS_BY_TONE: Record<StatTileTone, string> = {
  default: 'text-text',
  alert: 'text-error',
}

const FRAME_CLASS_BY_TONE: Record<StatTileTone, string> = {
  default: 'border-border',
  alert: 'border-error',
}

export function StatTile({
  label,
  value,
  hint,
  sparkline,
  color,
  tone,
}: {
  label: string
  value: string
  hint: string
  sparkline: ReadonlyArray<number>
  /** Couleur CSS du mini-graphique. */
  color: string
  tone: StatTileTone
}) {
  return (
    <div
      className={`relative overflow-hidden rounded border bg-surface px-4 pt-3 pb-14 ${FRAME_CLASS_BY_TONE[tone]}`}
    >
      <p className="text-ui font-medium text-text-muted">{label}</p>
      {/* La clé rejoue l'animation à chaque nouvelle valeur. */}
      <p
        key={value}
        className={`mt-1 animate-tick text-metric-lg tabular-nums ${VALUE_CLASS_BY_TONE[tone]}`}
      >
        {value}
      </p>
      <p className="min-h-[1.125rem] text-ui text-text-muted">{hint}</p>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-12">
        <Sparkline values={sparkline} color={color} />
      </div>
    </div>
  )
}
