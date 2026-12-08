import type { ComponentProps, ReactNode } from 'react'

import { clsxm } from './clsxm'

type Align = 'left' | 'right' | 'center'

const alignClasses: Record<Align, string> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
}

function Root({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      <table className="w-full text-sm">{children}</table>
    </div>
  )
}

function Head({ children }: { children: ReactNode }) {
  // En-tête sans fond teinté : un filet le sépare des lignes.
  return <thead className="border-b border-border">{children}</thead>
}

function Body({ children }: { children: ReactNode }) {
  return (
    <tbody className="divide-y divide-border-subtle [&>tr:hover]:bg-surface-muted">
      {children}
    </tbody>
  )
}

function Row({ className, children, ...props }: ComponentProps<'tr'>) {
  return (
    <tr className={clsxm('transition-colors', className)} {...props}>
      {children}
    </tr>
  )
}

function HeaderCell({
  align = 'left',
  className,
  children,
  ...props
}: ComponentProps<'th'> & { align?: Align }) {
  return (
    <th
      className={clsxm(
        'h-8 px-4 text-xs font-medium text-text-muted',
        alignClasses[align],
        className,
      )}
      {...props}
    >
      {children}
    </th>
  )
}

function Cell({
  align = 'left',
  className,
  children,
  ...props
}: ComponentProps<'td'> & { align?: Align }) {
  return (
    <td className={clsxm('px-4 py-2.5 text-text', alignClasses[align], className)} {...props}>
      {children}
    </td>
  )
}

export const Table = Object.assign(Root, {
  Head,
  Body,
  Row,
  HeaderCell,
  Cell,
})
