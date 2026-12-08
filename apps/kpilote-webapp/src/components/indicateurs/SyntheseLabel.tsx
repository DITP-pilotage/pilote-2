import { type ReactNode } from 'react'

// Libellé d'un bloc de la synthèse, suivi en gris de ce qui le précise : le
// référentiel comparé, la modalité sélectionnée, l'unité.
export function SyntheseLabel({
  details,
  children,
}: {
  details: ReadonlyArray<string | null>
  children: ReactNode
}) {
  const shownDetails = details.filter((detail) => detail !== null)
  return (
    <p className="text-ui font-medium text-text-muted">
      {children}
      {shownDetails.length > 0 && (
        <span className="ml-1.5 font-normal text-text-subtle">{shownDetails.join(' · ')}</span>
      )}
    </p>
  )
}
