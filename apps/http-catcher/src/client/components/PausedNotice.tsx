import { formatCount } from '@/client/lib/format'

const pendingLabelOf = (pendingCount: number): string => {
  if (pendingCount === 0) return 'Aucune requête reçue depuis.'
  if (pendingCount === 1) return '1 requête reçue depuis.'
  return `${formatCount(pendingCount)} requêtes reçues depuis.`
}

export function PausedNotice({
  pendingCount,
  onResume,
}: {
  pendingCount: number
  onResume: () => void
}) {
  return (
    <div
      role="status"
      className="mb-2 flex flex-wrap items-center gap-3 rounded border border-warning bg-warning-tinted px-3 py-2 text-ui"
    >
      <p>
        <span className="font-bold text-warning">Direct en pause.</span>{' '}
        {pendingLabelOf(pendingCount)}
      </p>
      <button type="button" onClick={onResume} className="font-medium text-primary underline">
        Reprendre
      </button>
    </div>
  )
}
