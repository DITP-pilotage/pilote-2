import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'
import type { ReactNode } from 'react'

import { clsxm } from './clsxm'

export type SegmentedControlOption<TValue extends string> = {
  value: TValue
  label: ReactNode
  icon?: ReactNode
}

type SegmentedControlProps<TValue extends string> = {
  // `null` : aucun segment sélectionné, quand la valeur courante ne correspond à aucune
  // option (une période réglée à la main hors des préréglages).
  value: TValue | null
  onValueChange: (value: TValue) => void
  options: readonly SegmentedControlOption<TValue>[]
  className?: string
  // Fournir l'un OU l'autre : `aria-label` pour un usage autonome,
  // `aria-labelledby` quand un `<label>` externe (ex. Field) décrit le groupe.
  'aria-label'?: string
  'aria-labelledby'?: string
  // Aide associée au groupe (ex. description d'un Field), annoncée avec lui.
  'aria-describedby'?: string | undefined
}

export function SegmentedControl<TValue extends string>({
  value,
  onValueChange,
  options,
  className,
  ...aria
}: SegmentedControlProps<TValue>) {
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      value={value ?? ''}
      onValueChange={(next) => {
        // Radix renvoie une chaîne vide quand on reclique le segment actif : on ignore pour rester non-déselectionnable
        if (next) onValueChange(next as TValue)
      }}
      aria-label={aria['aria-label']}
      aria-labelledby={aria['aria-labelledby']}
      aria-describedby={aria['aria-describedby']}
      // Piste grise, segment actif blanc cerné d'un filet : le choix se lit sans bleu.
      className={clsxm('inline-flex items-center rounded-md bg-surface-muted p-0.5', className)}
    >
      {options.map((option) => (
        <ToggleGroupPrimitive.Item
          key={option.value}
          value={option.value}
          className={clsxm(
            'inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-ui leading-5 text-text-muted transition-colors',
            'hover:text-text',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
            'data-[state=on]:bg-surface data-[state=on]:font-medium data-[state=on]:text-text data-[state=on]:ring-1 data-[state=on]:ring-border',
            '[&_svg]:size-4 [&_svg]:shrink-0',
          )}
        >
          {option.icon}
          {option.label}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  )
}
