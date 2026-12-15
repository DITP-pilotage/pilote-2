import { Slot as SlotPrimitive } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes, Ref } from 'react'

import { clsxm } from './clsxm'

// Hauteur commune des contrôles (boutons, sélecteurs, champs) : `--spacing-control`.
const CONTROL_SIZE = 'h-control px-3 text-sm'

const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-none border font-medium',
    'transition-colors duration-150',
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
    'disabled:border-border disabled:bg-disabled disabled:text-disabled-foreground disabled:cursor-not-allowed disabled:hover:bg-disabled',
    '[&_svg]:size-4 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        // Plein bleu : un seul par zone, pour l'action principale. La bordure reste
        // transparente : elle laisse voir le fond, y compris quand un appelant le change.
        primary: 'border-transparent bg-primary text-primary-foreground hover:bg-primary-hover',
        secondary:
          'border-secondary-border bg-secondary text-secondary-foreground hover:bg-secondary-hover',
        tertiary: 'border-transparent text-tertiary-foreground hover:bg-tertiary-hover',
      },
      size: {
        // `sm` et `md` partagent la hauteur des contrôles ; `sm` reste accepté pour les
        // appelants existants. `lg` sert aux rares appels à l'action hors application.
        sm: CONTROL_SIZE,
        md: CONTROL_SIZE,
        lg: 'h-10 px-4 text-sm',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
)

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    ref?: Ref<HTMLButtonElement>
  }

export function Button({ className, variant, size, asChild = false, ref, ...props }: ButtonProps) {
  const Comp = asChild ? SlotPrimitive.Slot : 'button'
  return (
    <Comp ref={ref} className={clsxm(buttonVariants({ variant, size }), className)} {...props} />
  )
}
