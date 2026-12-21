export function PauseButton({ isPaused, onToggle }: { isPaused: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={isPaused}
      onClick={onToggle}
      className="rounded border border-secondary-border bg-secondary px-3 py-1 text-ui font-medium text-secondary-foreground hover:bg-secondary-hover"
    >
      {isPaused ? 'Reprendre le direct' : 'Mettre en pause'}
    </button>
  )
}
