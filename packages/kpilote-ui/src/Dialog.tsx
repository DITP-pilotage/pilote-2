import { Dialog as DialogPrimitive } from 'radix-ui'
import type { ComponentProps } from 'react'

import { clsxm } from './clsxm'

function Root(props: ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root {...props} />
}

function Trigger(props: ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger {...props} />
}

function Portal(props: ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal {...props} />
}

function Overlay({ className, ...props }: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      className={clsxm('fixed inset-0 z-40 bg-black/40 backdrop-blur-sm', className)}
      {...props}
    />
  )
}

function Content({ className, ...props }: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Content
      className={clsxm(
        'fixed inset-x-4 top-[8vh] z-50 mx-auto flex max-h-[84vh] max-w-dialog flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-dialog focus:outline-none',
        className,
      )}
      {...props}
    />
  )
}

function Title({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={clsxm('text-base font-bold text-text', className)}
      {...props}
    />
  )
}

function Description({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={clsxm('mt-0.5 text-sm text-text-muted', className)}
      {...props}
    />
  )
}

function Close(props: ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close {...props} />
}

export const Dialog = Object.assign(Root, {
  Trigger,
  Portal,
  Overlay,
  Content,
  Title,
  Description,
  Close,
})
