import { useState } from 'react'

import { RequestDetail } from '@/client/components/RequestDetail'
import { describeRequest } from '@/client/lib/describeRequest'
import { formatTime } from '@/client/lib/time'
import type { CapturedRequestView } from '@/shared/capturedRequest'
import type { RequestKind } from '@/shared/stats'

// Les mêmes teintes que les séries du graphique de débit.
const DOT_CLASS_BY_KIND: Record<RequestKind, string> = {
  'matomo-event': 'bg-chart-1',
  'matomo-page-view': 'bg-chart-2',
  raw: 'bg-chart-3',
}

// Une ligne reçue à l'instant se signale ; celles de l'historique, non.
const FRESH_MS = 3000

const isFresh = (receivedAt: string): boolean =>
  Date.now() - new Date(receivedAt).getTime() < FRESH_MS

export function RequestRow({ view }: { view: CapturedRequestView }) {
  // Le détail n'est monté qu'une fois la ligne dépliée : 500 lignes repliées restent légères.
  const [isOpen, setIsOpen] = useState(false)
  const [arrivedLive] = useState(() => isFresh(view.receivedAt))
  const { label, summary, tags } = describeRequest(view)

  return (
    <li
      className={`border-b border-border-subtle bg-surface last:border-b-0 ${arrivedLive ? 'animate-arrival' : ''}`}
    >
      <details onToggle={(event) => setIsOpen(event.currentTarget.open)}>
        <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 text-ui hover:bg-tertiary-hover">
          <time dateTime={view.receivedAt} className="font-mono text-text-muted tabular-nums">
            {formatTime(view.receivedAt)}
          </time>
          <span className="w-24 shrink-0 truncate font-bold">{view.source}</span>
          <span className="flex w-44 shrink-0 items-baseline gap-2 font-medium">
            <span
              aria-hidden="true"
              className={`inline-block size-2 shrink-0 rounded-full ${DOT_CLASS_BY_KIND[view.decoded.kind]}`}
            />
            {label}
          </span>
          <span className="min-w-0 flex-1 truncate font-mono">{summary}</span>
          {view.duplicateOf === null ? null : (
            <span
              title={`Même envoi que la requête n° ${view.duplicateOf}, reçue moins d'une seconde avant.`}
              className="rounded bg-error-tinted px-1.5 text-xs font-bold text-error"
            >
              doublon
            </span>
          )}
          {tags.map((tag, index) => (
            <span
              key={`${tag}-${index}`}
              className="rounded border border-border bg-surface-muted px-1.5 font-mono text-xs text-text-muted"
            >
              {tag}
            </span>
          ))}
        </summary>
        {isOpen ? <RequestDetail view={view} /> : null}
      </details>
    </li>
  )
}
