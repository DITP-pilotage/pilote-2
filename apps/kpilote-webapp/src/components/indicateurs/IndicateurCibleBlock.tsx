import { type ReactElement, type ReactNode } from 'react'

import { SectionLabel } from '@/components/indicateurs/SectionLabel'

// Forme partagée par les états du bloc « Cible » : le libellé et son statut, une
// barre, puis la ligne de l'objectif.
export function IndicateurCibleBlock({
  status,
  bar,
  objectif = null,
  compact,
}: {
  status: ReactNode
  bar: ReactNode
  objectif?: ReactElement | null
  // Sur une carte : la barre se rapproche de son libellé, et la ligne de l'objectif
  // garde sa hauteur même vide pour que les cartes voisines restent alignées.
  compact: boolean
}) {
  const emptyObjectif = compact ? <div aria-hidden="true" className="mt-1.5 h-4" /> : null
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-ui">
        <SectionLabel>Cible</SectionLabel>
        {status}
      </div>
      <div className={compact ? 'mt-1.5' : 'mt-2'}>{bar}</div>
      {objectif ?? emptyObjectif}
    </div>
  )
}
