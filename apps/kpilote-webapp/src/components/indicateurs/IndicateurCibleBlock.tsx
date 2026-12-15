import { CardSection } from '@pilote/kpilote-ui/CardSection'
import { type ReactElement, type ReactNode } from 'react'

// Forme partagée par les états de la rubrique « Cible » : son statut en regard du libellé,
// une barre, puis la ligne de l'objectif.
export function IndicateurCibleBlock({
  status,
  bar,
  objectif = null,
  compact,
}: {
  status: ReactNode
  bar: ReactNode
  objectif?: ReactElement | null
  // Sur une carte : la ligne de l'objectif garde sa hauteur même vide, pour que les
  // cartes voisines restent alignées.
  compact: boolean
}) {
  const emptyObjectif = compact ? <div aria-hidden="true" className="mt-1.5 h-4" /> : null
  return (
    <CardSection label="Cible" aside={<span className="text-ui">{status}</span>}>
      {bar}
      {objectif ?? emptyObjectif}
    </CardSection>
  )
}
