import { clsxm } from './clsxm'

export type StackedBarSegment = { key: string; value: number; className: string }

// Répartition d'un total en segments proportionnels. Décorative : les nombres
// qu'elle illustre s'écrivent à côté, elle est donc masquée aux lecteurs d'écran.
export function StackedBar({
  segments,
  total,
  className,
}: {
  segments: ReadonlyArray<StackedBarSegment>
  total: number
  className?: string | undefined
}) {
  return (
    <div
      aria-hidden
      className={clsxm('flex h-2.5 overflow-hidden rounded-full bg-border', className)}
    >
      {total > 0
        ? segments.map((segment) => (
            <span
              key={segment.key}
              className={clsxm('h-full', segment.className)}
              style={{ width: `${(segment.value / total) * 100}%` }}
            />
          ))
        : null}
    </div>
  )
}
