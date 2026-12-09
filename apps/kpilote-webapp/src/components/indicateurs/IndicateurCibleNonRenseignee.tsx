import { IndicateurCibleBlock } from '@/components/indicateurs/IndicateurCibleBlock'

// Aucune cible pour l'individu : une piste vide à la place de la barre de progression.
export function IndicateurCibleNonRenseignee({ compact }: { compact: boolean }) {
  return (
    <IndicateurCibleBlock
      compact={compact}
      status={<span className="text-text-subtle">Non renseignée</span>}
      bar={<div aria-hidden="true" className="h-1 rounded-xs bg-border" />}
    />
  )
}
