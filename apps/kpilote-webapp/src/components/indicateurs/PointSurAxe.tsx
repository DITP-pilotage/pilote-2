import { toPercent } from '@/components/indicateurs/axePosition'
import { clsxm } from '@/lib/clsxm'

// Un point sur un axe qui va du minimum au maximum observés, avec un repère à la
// médiane. Le point de l'individu affiché est le seul élément en bleu. Décoratif : la
// valeur est écrite à côté. Le point glisse vers sa nouvelle place quand la valeur
// change (un autre individu, une autre modalité) : l'œil suit le déplacement.
export function PointSurAxe({
  position,
  medianePosition,
  isCurrent,
}: {
  position: number
  medianePosition: number | null
  isCurrent: boolean
}) {
  return (
    <span aria-hidden className="relative mx-1.25 block h-px bg-border">
      {medianePosition === null ? null : (
        <span
          className="absolute -top-1 h-2.25 w-px bg-border-strong"
          style={{ left: toPercent(medianePosition) }}
        />
      )}
      <span
        className={clsxm(
          'absolute -translate-x-1/2 rounded-full transition-[left] duration-300 ease-out motion-reduce:transition-none',
          isCurrent ? '-top-1 size-2.25 bg-primary' : '-top-0.75 size-1.75 bg-text-subtle',
        )}
        style={{ left: toPercent(position) }}
      />
    </span>
  )
}
