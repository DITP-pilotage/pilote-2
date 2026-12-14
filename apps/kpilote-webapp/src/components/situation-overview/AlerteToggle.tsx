import { type AlerteIndicateur } from '@pilote/kpilote-shared/situation'
import { pluralize } from '@pilote/kpilote-shared/texte'
import { Check } from 'lucide-react'

import { ALERTE_DISPLAY } from '@/components/situation-overview/alerteDisplay'
import { clsxm } from '@/lib/clsxm'

// Comme une pastille de confiance : une alerte sans indicateur ne se clique plus,
// sauf si elle est déjà sélectionnée, pour pouvoir la retirer.
export function AlerteToggle({
  alerte,
  count,
  isSelected,
  onToggle,
}: {
  alerte: AlerteIndicateur
  count: number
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
        'relative flex cursor-pointer items-center gap-2.5 rounded-md border bg-surface px-3 py-1.5 text-left transition-colors',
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
        <span className="truncate text-xs text-text-muted">{display.hint}</span>
      </span>
      {isSelected ? (
        <Check className="absolute top-2 right-2 size-4 text-primary" aria-hidden />
      ) : null}
    </button>
  )
}
