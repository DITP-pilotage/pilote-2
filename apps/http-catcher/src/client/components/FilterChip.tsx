export function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded bg-primary-tinted py-0.5 pr-1 pl-2 text-ui font-medium text-primary">
      {label}
      <button
        type="button"
        aria-label={`Retirer le filtre ${label}`}
        onClick={onClear}
        className="rounded px-1 hover:bg-surface-tinted"
      >
        ✕
      </button>
    </span>
  )
}
