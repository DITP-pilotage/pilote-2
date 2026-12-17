import {
  type AlerteIndicateur,
  type AlerteIndicateurApiModel,
} from '@pilote/kpilote-shared/situation'
import { pluralize } from '@pilote/kpilote-shared/texte'
import { NumberSkeleton } from '@pilote/kpilote-ui/NumberSkeleton'
import { Check } from 'lucide-react'

import { ALERTE_DISPLAY } from '@/components/situation-overview/alerteDisplay'
import { clsxm } from '@/lib/clsxm'

// Comme une pastille de confiance : une alerte sans indicateur ne se clique plus,
// sauf si elle est déjà sélectionnée, pour pouvoir la retirer. Tant que les compteurs
// ne sont pas arrivés (`count` absent), un squelette tient la place du compte et de
// son libellé, dont le pluriel dépend du compte.
export function AlerteToggle({
  alerte,
  count,
  indicateurs,
  isSelected,
  onToggle,
}: {
  alerte: AlerteIndicateur
  count: number | undefined
  // Premiers indicateurs concernés, par nom : le compteur dit le total.
  indicateurs: ReadonlyArray<AlerteIndicateurApiModel>
  isSelected: boolean
  onToggle: () => void
}) {
  const display = ALERTE_DISPLAY[alerte]
  const Icon = display.icon
  const isEmpty = count === 0 && !isSelected
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      disabled={isEmpty}
      onClick={onToggle}
      className={clsxm(
        'flex cursor-pointer flex-col gap-1 rounded-md border bg-surface px-4 pt-3.5 pb-4 text-left transition-colors',
        'disabled:cursor-default disabled:opacity-60',
        isSelected
          ? 'border-primary ring-1 ring-primary'
          : 'border-border enabled:hover:border-primary',
      )}
    >
      {/* L'icône à droite laisse toute la largeur au texte ; sélectionnée, la coche prend sa
          place, la carte ne change pas de taille. */}
      <span className="flex items-start justify-between gap-2">
        {count === undefined ? (
          <NumberSkeleton className="w-40 text-lg" />
        ) : (
          <span>
            <span className="text-lg font-extrabold tabular-nums">{count}</span>{' '}
            {pluralize({ count, singular: display.singular, plural: display.plural })}
          </span>
        )}
        <span
          className={clsxm(
            'flex size-7 shrink-0 items-center justify-center rounded-full',
            isSelected ? 'bg-primary text-white' : display.iconClassName,
          )}
        >
          {isSelected ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Icon className="size-4" aria-hidden />
          )}
        </span>
      </span>
      {indicateurs.length > 0 ? (
        <span className="line-clamp-6 text-xs text-text-muted">
          {indicateurs.map((indicateur) => indicateur.nom).join(', ')}
          {(count ?? 0) > indicateurs.length ? ', …' : null}
        </span>
      ) : null}
    </button>
  )
}
