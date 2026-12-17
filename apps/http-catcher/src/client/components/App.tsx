import { ClearButton } from '@/client/components/ClearButton'
import { LiveIndicator } from '@/client/components/LiveIndicator'
import { RequestList } from '@/client/components/RequestList'
import { SourceFilter } from '@/client/components/SourceFilter'
import { useRequestStream } from '@/client/lib/useRequestStream'
import { useSourceFilter } from '@/client/lib/useSourceFilter'

export function App() {
  const { source, setSource } = useSourceFilter()
  const status = useRequestStream({ source })

  return (
    <div className="min-h-screen bg-surface font-sans text-text">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-4 border-b border-border bg-surface-raised px-6 py-3">
        <h1 className="text-lg font-bold">Requêtes captées</h1>
        <LiveIndicator status={status} />
        <div className="ml-auto flex items-center gap-3">
          <SourceFilter source={source} onChange={setSource} />
          <ClearButton source={source} />
        </div>
      </header>
      <main className="px-6 py-4">
        <RequestList source={source} />
      </main>
    </div>
  )
}
