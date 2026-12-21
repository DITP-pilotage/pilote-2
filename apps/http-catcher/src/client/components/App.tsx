import { useState } from 'react'

import { ActiveFilters } from '@/client/components/ActiveFilters'
import { ClearButton } from '@/client/components/ClearButton'
import { LiveIndicator } from '@/client/components/LiveIndicator'
import { PauseButton } from '@/client/components/PauseButton'
import { RequestList } from '@/client/components/RequestList'
import { SourceBreakdown } from '@/client/components/SourceBreakdown'
import { SourceFilter } from '@/client/components/SourceFilter'
import { StatTiles } from '@/client/components/StatTiles'
import { ThroughputChart } from '@/client/components/ThroughputChart'
import { TopActions } from '@/client/components/TopActions'
import { WindowPicker } from '@/client/components/WindowPicker'
import type { ActionFilter, TimeRange } from '@/client/lib/requestFilters'
import { useRequestStream } from '@/client/lib/useRequestStream'
import { useSourceFilter } from '@/client/lib/useSourceFilter'
import { useStatsRefresh } from '@/client/lib/useStatsRefresh'
import { useStatsWindow } from '@/client/lib/useStatsWindow'
import type { StatsWindow } from '@/shared/stats'

export function App() {
  const { source, setSource } = useSourceFilter()
  const { timeWindow, setTimeWindow } = useStatsWindow()
  const [action, setAction] = useState<ActionFilter | null>(null)
  const [range, setRange] = useState<TimeRange | null>(null)
  const [pausedAt, setPausedAt] = useState<string | null>(null)
  const isPaused = pausedAt !== null

  const status = useRequestStream()
  useStatsRefresh({ timeWindow, isPaused })

  const changeWindow = (nextWindow: StatsWindow): void => {
    // Une tranche de l'ancienne fenêtre n'a pas d'équivalent dans la nouvelle.
    setRange(null)
    setTimeWindow(nextWindow)
  }

  const resume = (): void => setPausedAt(null)

  return (
    <div className="min-h-screen bg-surface-muted text-text">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-4 border-b border-border bg-surface px-6 py-3">
        <h1 className="text-brand font-bold">Requêtes captées</h1>
        <LiveIndicator status={status} isPaused={isPaused} />
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <WindowPicker timeWindow={timeWindow} onChange={changeWindow} />
          <SourceFilter source={source} onChange={setSource} />
          <PauseButton
            isPaused={isPaused}
            onToggle={() => setPausedAt(isPaused ? null : new Date().toISOString())}
          />
          <ClearButton source={source} />
        </div>
      </header>
      <main className="flex flex-col gap-4 px-6 py-4">
        <StatTiles source={source} timeWindow={timeWindow} />
        <ThroughputChart
          source={source}
          timeWindow={timeWindow}
          selectedRange={range}
          onSelectRange={setRange}
        />
        <div className="grid gap-4 lg:grid-cols-2">
          <TopActions
            source={source}
            timeWindow={timeWindow}
            selectedAction={action}
            onSelectAction={setAction}
          />
          <SourceBreakdown source={source} timeWindow={timeWindow} onSelectSource={setSource} />
        </div>
        <section>
          <header className="mb-2 flex flex-wrap items-center gap-2">
            <h2 className="text-ui font-bold">Requêtes</h2>
            <ActiveFilters
              action={action}
              range={range}
              onClearAction={() => setAction(null)}
              onClearRange={() => setRange(null)}
            />
          </header>
          <RequestList filters={{ source, action, range }} pausedAt={pausedAt} onResume={resume} />
        </section>
      </main>
    </div>
  )
}
