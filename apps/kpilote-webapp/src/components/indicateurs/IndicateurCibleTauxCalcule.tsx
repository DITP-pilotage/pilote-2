import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { type Cible } from '@/components/indicateurs/cible'
import { IndicateurCibleBlock } from '@/components/indicateurs/IndicateurCibleBlock'
import { IndicateurCibleObjectif } from '@/components/indicateurs/IndicateurCibleObjectif'
import { ProgressBar } from '@pilote/kpilote-ui/ProgressBar'
import { formatNumberFr } from '@/lib/format'

export function IndicateurCibleTauxCalcule({
  cible,
  taux,
  unite,
  compact,
}: {
  cible: Cible
  taux: number
  unite: UniteIndicateurApiModel | null
  compact: boolean
}) {
  return (
    <IndicateurCibleBlock
      compact={compact}
      status={<span className="font-medium tabular-nums text-text">{formatNumberFr(taux)} %</span>}
      bar={
        <ProgressBar
          value={taux}
          tone="primary"
          label={`Progression vers l'objectif : ${formatNumberFr(taux)} %`}
        />
      }
      objectif={<IndicateurCibleObjectif cible={cible} unite={unite} />}
    />
  )
}
