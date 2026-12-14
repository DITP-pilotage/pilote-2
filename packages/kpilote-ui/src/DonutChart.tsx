import { type ReactNode } from 'react'

import { clsxm } from './clsxm'

export type DonutSegment = { key: string; value: number; className: string }

const VIEWBOX = 100
const THICKNESS = 10
// Un segment mis en avant s'épaissit : le rayon lui laisse la place.
const HIGHLIGHTED_THICKNESS = 14
const RADIUS = (VIEWBOX - HIGHLIGHTED_THICKNESS) / 2
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
// Espace entre deux segments, en unités de périmètre : les parts se distinguent
// sans liseré.
const GAP = 1.6
// Opacité des segments qui ne sont pas mis en avant.
const DIMMED_OPACITY = 0.25

type DonutArc = DonutSegment & { length: number; start: number }

// Longueur et départ de chaque segment sur le périmètre, dans l'ordre donné.
const buildArcs = (segments: ReadonlyArray<DonutSegment>): ReadonlyArray<DonutArc> => {
  // kpilote-ui ne dépend pas d'es-toolkit : les deux sommes s'écrivent à la main.
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  if (total === 0) return []
  const lengths = segments.map((segment) => (segment.value / total) * CIRCUMFERENCE)
  return segments.map((segment, index) => ({
    ...segment,
    length: lengths[index] ?? 0,
    start: lengths.slice(0, index).reduce((sum, length) => sum + length, 0),
  }))
}

// Anneau de répartition d'un total. Décoratif : les nombres qu'il illustre
// s'écrivent à côté, il est donc masqué aux lecteurs d'écran. Les segments
// `highlighted` restent pleins, les autres s'estompent ; sans mise en avant, tous
// sont pleins. `className` d'un segment : une couleur de trait (`stroke-…`).
// Mise en avant et changement de répartition s'animent (longueur, position,
// épaisseur, opacité passent par `style`, que les transitions CSS suivent).
export function DonutChart({
  segments,
  highlighted = [],
  center,
  className,
}: {
  segments: ReadonlyArray<DonutSegment>
  highlighted?: ReadonlyArray<string>
  center?: ReactNode
  className?: string | undefined
}) {
  // Les segments vides restent dessinés (longueur nulle) : une part qui apparaît
  // ou disparaît s'anime comme les autres.
  const gap = segments.filter((segment) => segment.value > 0).length > 1 ? GAP : 0
  return (
    <div className={clsxm('relative aspect-square', className)}>
      <svg viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`} aria-hidden className="size-full -rotate-90">
        <circle
          cx={VIEWBOX / 2}
          cy={VIEWBOX / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={THICKNESS}
          className="stroke-surface-muted"
        />
        {buildArcs(segments).map((segment) => {
          const isHighlighted = highlighted.includes(segment.key)
          const isDimmed = highlighted.length > 0 && !isHighlighted
          return (
            <circle
              key={segment.key}
              cx={VIEWBOX / 2}
              cy={VIEWBOX / 2}
              r={RADIUS}
              fill="none"
              style={{
                strokeWidth: isHighlighted ? HIGHLIGHTED_THICKNESS : THICKNESS,
                strokeDasharray: `${Math.max(segment.length - gap, 0)} ${CIRCUMFERENCE}`,
                strokeDashoffset: -segment.start,
                opacity: isDimmed ? DIMMED_OPACITY : 1,
              }}
              className={clsxm(
                'transition-[stroke-dasharray,stroke-dashoffset,stroke-width,opacity] duration-500 ease-out motion-reduce:transition-none',
                segment.className,
              )}
            />
          )
        })}
      </svg>
      {center ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center">{center}</div>
      ) : null}
    </div>
  )
}
