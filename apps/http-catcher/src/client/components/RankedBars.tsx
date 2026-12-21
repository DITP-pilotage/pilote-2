import { formatCount } from '@/client/lib/format'

export type RankedItem = { key: string; label: string; count: number; isSelected: boolean }

const PERCENT = 100

/** Classement en barres : la plus longue est le maximum, un clic sur une ligne la choisit. */
export function RankedBars({
  items,
  emptyLabel,
  onSelect,
}: {
  items: ReadonlyArray<RankedItem>
  emptyLabel: string
  onSelect: (key: string) => void
}) {
  if (items.length === 0) return <p className="text-ui text-text-muted">{emptyLabel}</p>

  const maxCount = Math.max(...items.map((item) => item.count))

  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => (
        <li key={item.key}>
          <button
            type="button"
            aria-pressed={item.isSelected}
            onClick={() => onSelect(item.key)}
            className={`relative flex w-full items-center justify-between gap-3 overflow-hidden rounded px-2 py-1.5 text-left text-ui hover:bg-tertiary-hover ${item.isSelected ? 'shadow-row-current font-medium' : ''}`}
          >
            <span
              aria-hidden="true"
              className={`absolute inset-y-0 left-0 transition-[width] duration-300 ${item.isSelected ? 'bg-surface-tinted-strong' : 'bg-surface-tinted'}`}
              style={{ width: `${(item.count / maxCount) * PERCENT}%` }}
            />
            <span className="relative min-w-0 truncate">{item.label}</span>
            <span className="relative font-medium tabular-nums">{formatCount(item.count)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
