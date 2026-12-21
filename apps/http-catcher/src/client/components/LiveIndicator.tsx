import type { StreamStatus } from '@/client/lib/useRequestStream'

type IndicatorState = 'live' | 'paused' | 'disconnected'

const stateOf = ({
  status,
  isPaused,
}: {
  status: StreamStatus
  isPaused: boolean
}): IndicatorState => {
  if (status === 'disconnected') return 'disconnected'
  return isPaused ? 'paused' : 'live'
}

const LABEL_BY_STATE: Record<IndicatorState, string> = {
  live: 'En direct',
  paused: 'En pause',
  disconnected: 'Déconnecté',
}

const DOT_CLASS_BY_STATE: Record<IndicatorState, string> = {
  live: 'bg-success',
  paused: 'bg-warning',
  disconnected: 'bg-error',
}

const TEXT_CLASS_BY_STATE: Record<IndicatorState, string> = {
  live: 'text-success',
  paused: 'text-warning',
  disconnected: 'text-error',
}

export function LiveIndicator({ status, isPaused }: { status: StreamStatus; isPaused: boolean }) {
  const state = stateOf({ status, isPaused })

  return (
    <p className={`flex items-center gap-2 text-ui font-medium ${TEXT_CLASS_BY_STATE[state]}`}>
      <span aria-hidden="true" className="relative flex size-2">
        {state === 'live' ? (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-success-425 opacity-75" />
        ) : null}
        <span className={`relative inline-flex size-2 rounded-full ${DOT_CLASS_BY_STATE[state]}`} />
      </span>
      {LABEL_BY_STATE[state]}
    </p>
  )
}
