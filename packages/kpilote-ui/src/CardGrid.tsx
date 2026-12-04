import type { ReactNode } from 'react'

type CardGridProps = {
  children: ReactNode
}

export function CardGrid({ children }: CardGridProps) {
  // Autant de colonnes de 280 px au moins que la largeur en accueille : quatre cartes
  // de front sur un écran large, une seule sur mobile.
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(17.5rem,100%),1fr))] gap-4">
      {children}
    </div>
  )
}
