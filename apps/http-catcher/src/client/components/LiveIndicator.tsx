import type { StreamStatus } from '@/client/lib/useRequestStream'

const LABEL_BY_STATUS: Record<StreamStatus, string> = {
  live: 'En direct',
  disconnected: 'Déconnecté',
}

const DOT_CLASS_BY_STATUS: Record<StreamStatus, string> = {
  live: 'bg-success',
  disconnected: 'bg-danger',
}

const TEXT_CLASS_BY_STATUS: Record<StreamStatus, string> = {
  live: 'text-success',
  disconnected: 'text-danger',
}

export function LiveIndicator({ status }: { status: StreamStatus }) {
  return (
    <p className={`flex items-center gap-2 text-sm font-medium ${TEXT_CLASS_BY_STATUS[status]}`}>
      <span
        aria-hidden="true"
        className={`inline-block size-2 rounded-full ${DOT_CLASS_BY_STATUS[status]}`}
      />
      {LABEL_BY_STATUS[status]}
    </p>
  )
}
