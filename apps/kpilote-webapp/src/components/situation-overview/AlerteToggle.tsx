import {
  type AlerteIndicateur,
  type AlerteIndicateurApiModel,
} from '@pilote/kpilote-shared/situation'
import { pluralize } from '@pilote/kpilote-shared/texte'
import { Check } from 'lucide-react'

import { ALERTE_DISPLAY } from '@/components/situation-overview/alerteDisplay'
import { clsxm } from '@/lib/clsxm'

// Comme une pastille de confiance : une alerte sans indicateur ne se clique plus,
// sauf si elle est déjà sélectionnée, pour pouvoir la retirer.
export function AlerteToggle({
  alerte,
  count,
  indicateurs,
  isSelected,
  onToggle,
}: {
  alerte: AlerteIndicateur
  count: number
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
        'relative flex cursor-pointer items-start gap-2.5 rounded-md border bg-surface py-2 pr-7 pl-3 text-left transition-colors',
        'disabled:cursor-default disabled:opacity-60',
        isSelected
          ? 'border-primary ring-1 ring-primary'
          : 'border-border enabled:hover:border-primary',
      )}
    >
      <span
        className={clsxm(
          'flex size-7 shrink-0 items-center justify-center rounded-full',
          display.iconClassName,
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-col">
        <span>
          <span className="text-lg font-extrabold tabular-nums">{count}</span>{' '}
          {pluralize({ count, singular: display.singular, plural: display.plural })}
        </span>
        {indicateurs.length > 0 ? (
          <span className="line-clamp-2 text-xs text-text-muted">
            {indicateurs.map((indicateur) => indicateur.nom).join(', ')}
            {count > indicateurs.length ? ', …' : null}
          </span>
        ) : null}
      </span>
      {isSelected ? (
        <Check className="absolute top-2 right-2 size-4 text-primary" aria-hidden />
      ) : null}
    </button>
  )
}
