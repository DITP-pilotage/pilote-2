import { IndicateurCibleBlock } from '@/components/indicateurs/IndicateurCibleBlock'
import { HatchedBar } from '@pilote/kpilote-ui/HatchedBar'

// L'indicateur attend une cible et l'individu n'en a pas : c'est un manque à combler,
// d'où la piste hachurée. Le libellé visible reste court et muet pour un lecteur
// d'écran : la barre porte la phrase complète.
export function IndicateurCibleNonRenseignee({ compact }: { compact: boolean }) {
  return (
    <IndicateurCibleBlock
      compact={compact}
      status={
        <span aria-hidden="true" className="text-text-subtle">
          Non renseignée
        </span>
      }
      bar={<HatchedBar tone="warning" label="Cible attendue non renseignée" />}
    />
  )
}
