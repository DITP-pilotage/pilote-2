import type { ReactNode } from 'react'

import { Text } from './Typography'

function Root({ children }: { children: ReactNode }) {
  return (
    // Un objet de la page : cadre d'un pixel, sans aplat teinté.
    <dl className="grid grid-cols-[max-content_1fr] items-baseline gap-x-10 gap-y-3 rounded-lg border border-border bg-surface px-6 py-5">
      {children}
    </dl>
  )
}

function Item({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <>
      <Text as="dt" variant="kicker" tone="muted">
        {label}
      </Text>
      <Text as="dd" weight="medium">
        {children}
      </Text>
    </>
  )
}

export const DescriptionList = Object.assign(Root, { Item })
