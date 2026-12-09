import { IndicateurCibleBlock } from '@/components/indicateurs/IndicateurCibleBlock'

// L'indicateur n'attend pas de cible : son absence est normale, la piste reste neutre.
export function IndicateurCibleNonAttendue({ compact }: { compact: boolean }) {
  return (
    <IndicateurCibleBlock
      compact={compact}
      status={<span className="text-text-subtle">Non attendue</span>}
      bar={<div aria-hidden="true" className="h-1 rounded-xs bg-border" />}
    />
  )
}
