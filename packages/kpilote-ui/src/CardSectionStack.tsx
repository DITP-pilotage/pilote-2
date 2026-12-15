import type { ReactNode } from 'react'

import { clsxm } from './clsxm'

// Pile de rubriques (`CardSection`) d'une carte ou d'une synthèse. L'espacement entre
// rubriques se règle ici et nulle part ailleurs : une rubrique ne porte pas de marge.
export function CardSectionStack({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={clsxm('flex flex-col gap-4', className)}>{children}</div>
}
