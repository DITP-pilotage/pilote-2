import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { type EvolutionPeriod } from '@/components/indicateurs/evolutionPeriod'
import { IndicateurValeursChart } from '@/components/indicateurs/IndicateurValeursChart'
import { IndicateurValeursDecomposeesChart } from '@/components/indicateurs/IndicateurValeursDecomposeesChart'
import { type MonthRange } from '@/components/indicateurs/MonthlySeries'
import { type Decomposition } from '@/lib/axes/decomposition'
import { type AxeWithModalites } from '@/lib/axes/selection'

// La courbe de la sélection courante, ou une courbe par modalité de l'axe décomposé.
export function IndicateurEvolutionChart({
  indicateurId,
  individuId,
  unite,
  modalites,
  legend,
  showEnsemble,
  decomposition,
  period,
  onPeriodChange,
}: {
  indicateurId: string
  individuId: string
  unite: UniteIndicateurApiModel | null
  modalites: ReadonlyArray<string>
  legend: string | null
  showEnsemble: boolean
  decomposition: { axe: AxeWithModalites; value: Decomposition } | null
  period: EvolutionPeriod
  onPeriodChange: (range: MonthRange) => void
}) {
  if (decomposition === null) {
    return (
      <IndicateurValeursChart
        indicateurId={indicateurId}
        individuId={individuId}
        unite={unite}
        modalites={modalites}
        legend={legend}
        period={period}
        onPeriodChange={onPeriodChange}
      />
    )
  }
  return (
    <IndicateurValeursDecomposeesChart
      indicateurId={indicateurId}
      individuId={individuId}
      unite={unite}
      modalites={modalites}
      legend={legend ?? 'Ensemble'}
      showEnsemble={showEnsemble}
      decomposition={decomposition.value}
      axeNom={decomposition.axe.nom}
      period={period}
      onPeriodChange={onPeriodChange}
    />
  )
}
