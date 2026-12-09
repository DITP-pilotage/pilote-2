import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { type Cible } from '@/components/indicateurs/cible'
import { IndicateurCibleBlock } from '@/components/indicateurs/IndicateurCibleBlock'
import { IndicateurCibleObjectif } from '@/components/indicateurs/IndicateurCibleObjectif'
import { HatchedBar } from '@pilote/kpilote-ui/HatchedBar'

// Une cible existe mais aucun taux ne se calcule : la piste est hachurée rouge, car une
// barre vide se lirait « 0 % ». Le tiret est muet pour un lecteur d'écran, la barre dit
// déjà pourquoi il n'y a pas de taux.
export function IndicateurCibleTauxNonCalculable({
  cible,
  unite,
  compact,
}: {
  cible: Cible
  unite: UniteIndicateurApiModel | null
  compact: boolean
}) {
  return (
    <IndicateurCibleBlock
      compact={compact}
      status={
        <span aria-hidden="true" className="font-medium tabular-nums text-text">
          -
        </span>
      }
      bar={<HatchedBar tone="danger" label="Progression vers l'objectif non calculable" />}
      objectif={<IndicateurCibleObjectif cible={cible} unite={unite} />}
    />
  )
}
