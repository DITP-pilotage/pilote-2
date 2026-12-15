import type { ReactNode } from 'react'

type CardGridProps = {
  children: ReactNode
}

export function CardGrid({ children }: CardGridProps) {
  // Autant de colonnes de 280 px au moins que la largeur en accueille : quatre cartes
  // de front sur un écran large, une seule sur mobile. Chaque carte (`EntityCard`) occupe
  // deux rangées, l'en-tête et le contenu : elles sont communes aux cartes d'une même
  // ligne, dont les contenus commencent à la même hauteur quel que soit leur titre.
  return <div className="grid grid-cols-cards gap-4">{children}</div>
}
