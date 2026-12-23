import { useState } from 'react'

import { RequestDetail } from '@/client/components/RequestDetail'
import { describeRequest } from '@/client/lib/describeRequest'
import { formatTime } from '@/client/lib/time'
import type { CapturedRequestView } from '@/shared/capturedRequest'

export function RequestRow({ view }: { view: CapturedRequestView }) {
  // Le détail n'est monté qu'une fois la ligne dépliée : 500 lignes repliées restent légères.
  const [isOpen, setIsOpen] = useState(false)
  const { label, summary, tags } = describeRequest(view)

  return (
    <li className="border-b border-border bg-surface-raised">
      <details onToggle={(event) => setIsOpen(event.currentTarget.open)}>
        <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 font-mono text-sm">
          <time dateTime={view.receivedAt} className="text-text-muted">
            {formatTime(view.receivedAt)}
          </time>
          <span className="w-24 shrink-0 truncate font-bold">{view.source}</span>
          <span className="w-44 shrink-0 text-accent">{label}</span>
          <span className="min-w-0 flex-1 truncate">{summary}</span>
          {tags.map((tag, index) => (
            <span
              key={`${tag}-${index}`}
              className="rounded border border-border bg-surface px-1.5 text-xs text-text-muted"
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
