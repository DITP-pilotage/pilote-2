import { STATS_WINDOWS, type StatsWindow } from '@/shared/stats'

const LABEL_BY_WINDOW: Record<StatsWindow, string> = {
  '5m': '5 min',
  '30m': '30 min',
  '1h': '1 h',
  '24h': '24 h',
}

export function WindowPicker({
  timeWindow,
  onChange,
}: {
  timeWindow: StatsWindow
  onChange: (timeWindow: StatsWindow) => void
}) {
  return (
    <div role="group" aria-label="Fenêtre" className="flex rounded border border-secondary-border">
      {STATS_WINDOWS.map((candidate) => (
        <button
          key={candidate}
          type="button"
          aria-pressed={candidate === timeWindow}
          onClick={() => onChange(candidate)}
          className={`px-3 py-1 text-ui font-medium first:rounded-l last:rounded-r ${candidate === timeWindow ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary-hover'}`}
        >
          {LABEL_BY_WINDOW[candidate]}
        </button>
      ))}
    </div>
  )
}
