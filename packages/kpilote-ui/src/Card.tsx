import type { ComponentProps, ReactNode } from 'react'

import { Heading, Text } from './Typography'
import { clsxm } from './clsxm'

type CardProps = Omit<ComponentProps<'div'>, 'title'> & {
  kicker?: ReactNode
  /** Titre du bloc, en tête du cadre. */
  title?: ReactNode
  /** Précision alignée à droite du titre : un nombre d'éléments, une unité. */
  hint?: ReactNode
}

// Cadre d'un objet (une carte, un tableau, un graphique) : bordure d'un pixel et rayon
// de 8 px. Une zone de page ne s'encadre pas, elle se sépare par l'espace et son titre.
export function Card({ kicker, title, hint, className, children, ...props }: CardProps) {
  const hasTitleRow = Boolean(title) || Boolean(hint)
  return (
    <div
      className={clsxm('rounded-lg border border-border bg-surface px-4 pb-4 pt-3.5', className)}
      {...props}
    >
      {kicker && (
        <Text as="p" variant="kicker" className="mb-2">
          {kicker}
        </Text>
      )}
      {hasTitleRow && (
        <div className="mb-2.5 flex items-baseline justify-between gap-3">
          {title && (
            <Heading as="h3" size="sm">
              {title}
            </Heading>
          )}
          {hint && <span className="text-[13px] text-text-subtle">{hint}</span>}
        </div>
      )}
      {children}
    </div>
  )
}
