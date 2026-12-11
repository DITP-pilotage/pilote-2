import { Inbox } from 'lucide-react'
import type { ReactNode } from 'react'

import { Text } from './Typography'
import { clsxm } from './clsxm'

type EmptyStateProps = {
  title: ReactNode
  description?: ReactNode
  icon?: ReactNode
  className?: string
}

export function EmptyState({ title, description, icon, className }: EmptyStateProps) {
  return (
    <div
      className={clsxm(
        'flex flex-col items-center gap-3 rounded-lg bg-surface-muted px-6 py-16 text-center',
        className,
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-surface text-text-muted">
        {icon ?? <Inbox className="size-5" aria-hidden />}
      </div>
      <Text weight="medium">{title}</Text>
      {description && <Text tone="muted">{description}</Text>}
    </div>
  )
}
