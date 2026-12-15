import { Slot as SlotPrimitive } from 'radix-ui'
import { ArrowUpRight } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

import { Heading, Text } from './Typography'
import { clsxm } from './clsxm'

type EntityCardProps = Omit<ComponentProps<'div'>, 'title'> & {
  asChild?: boolean
  kicker?: ReactNode
  title: ReactNode
  // Contenu principal, aligné sous le titre, qui occupe la hauteur restante de
  // la carte (via flex-1). Le contenu gère lui-même son alignement interne.
  body?: ReactNode
  // Légende de pied de carte, épinglée en bas.
  footer?: ReactNode
  // Actions posées dans le coin de la carte (bouton, menu…). Elles restent hors
  // de la carte, et donc hors du lien quand la carte en est un : un bouton dans
  // un lien n'est ni valide ni accessible. Pour réagir au survol ou au focus de
  // la carte, elles utilisent le groupe `entity-card`
  // (`group-hover/entity-card:opacity-100`).
  actions?: ReactNode
}

// Le survol et le focus restent neutres : dans une carte, le bleu est réservé au
// titre, à l'épingle et à la barre de cible.
const styles = [
  'group relative flex h-full min-w-0 flex-col overflow-hidden rounded-lg bg-surface px-4 py-3.5',
  'border border-border transition-colors duration-150',
  'hover:border-border-strong hover:bg-surface-muted',
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
].join(' ')

export function EntityCard({
  asChild = false,
  kicker,
  title,
  body,
  footer,
  actions,
  className,
  children,
  ...props
}: EntityCardProps) {
  const Comp = asChild ? SlotPrimitive.Slot : 'div'
  const card = (
    <Comp className={clsxm(styles, className)} {...props}>
      {kicker && (
        <Text as="span" variant="kicker" className="mb-0.5">
          {kicker}
        </Text>
      )}
      {/* Deux lignes au plus, et la place du coin droit réservée à l'action ou à la flèche. */}
      <Heading as="h3" size="title-sm" tone="primary" className="line-clamp-2 pr-7">
        {title}
      </Heading>
      <SlotPrimitive.Slottable>{children}</SlotPrimitive.Slottable>
      {body && <div className="flex flex-1 flex-col">{body}</div>}
      {footer && (
        <Text as="div" variant="caption" tone="subtle" className="mt-auto pt-3">
          {footer}
        </Text>
      )}
      {actions ? null : (
        <ArrowUpRight
          className="absolute right-4 top-4 size-4 text-text-subtle opacity-0 transition-opacity group-hover:opacity-100"
          aria-hidden
        />
      )}
    </Comp>
  )
  if (!actions) return card
  return (
    <div className="group/entity-card relative h-full">
      {card}
      <div className="absolute right-2.5 top-2.5">{actions}</div>
    </div>
  )
}
