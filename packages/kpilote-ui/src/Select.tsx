import { Select as SelectPrimitive } from 'radix-ui'
import { ChevronDown } from 'lucide-react'
import type { ComponentProps } from 'react'

import { clsxm } from './clsxm'
import { FIELD_CLASS_NAME } from './fieldClassName'

export const Select = SelectPrimitive.Root
export const SelectValue = SelectPrimitive.Value
export const SelectGroup = SelectPrimitive.Group

export function SelectLabel({ className, ...props }: ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      className={clsxm('px-2 py-1.5 text-xs font-medium text-text-subtle', className)}
      {...props}
    />
  )
}

export function SelectTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      className={clsxm(
        FIELD_CLASS_NAME,
        // La hauteur est fixe : une valeur trop longue se coupe par « … » au lieu de passer
        // à la ligne.
        'inline-flex h-control items-center justify-between gap-2 px-3 text-sm font-medium',
        '[&>span:first-child]:min-w-0 [&>span:first-child]:truncate',
        'data-[placeholder]:font-normal data-[placeholder]:text-text-subtle',
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon className="shrink-0">
        <ChevronDown className="size-4 text-text" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

export function SelectContent({
  className,
  children,
  position = 'popper',
  ...props
}: ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position={position}
        sideOffset={6}
        className={clsxm(
          'z-50 max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-border bg-surface shadow-popover',
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport className="max-h-[var(--radix-select-content-available-height)] overflow-y-auto p-1.5">
          {children}
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}

export function SelectItem({
  className,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={clsxm(
        'relative flex cursor-pointer select-none items-center rounded-md px-2.5 py-2 text-sm text-text outline-none',
        // Ligne survolée en gris neutre ; la teinte est réservée à l'option choisie.
        'data-[highlighted]:bg-surface-muted',
        'data-[state=checked]:bg-surface-tinted data-[state=checked]:font-medium',
        'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  )
}
