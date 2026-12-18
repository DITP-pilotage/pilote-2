import { SegmentedControl } from '@pilote/kpilote-ui/SegmentedControl'
import { useSuspenseQueries } from '@tanstack/react-query'
import { useId } from 'react'

import {
  EVOLUTION_PERIODS,
  type EvolutionPeriod,
  formatMonthRange,
  LABEL_BY_EVOLUTION_PERIOD,
  resolvePeriod,
  resolvePeriodRange,
} from '@/components/indicateurs/evolutionPeriod'
import { type EvolutionSerie } from '@/components/indicateurs/evolutionSeries'
import { monthBoundsOf } from '@/components/indicateurs/MonthlySeries'
import { indicateurValeursQueryOptions } from '@/queries/indicateurs'

const PERIOD_OPTIONS = EVOLUTION_PERIODS.map((period) => ({
  value: period,
  label: LABEL_BY_EVOLUTION_PERIOD[period],
}))

export function EvolutionPeriodControl({
  indicateurId,
  individuId,
  series,
  chosenPeriod,
  onPeriodChange,
}: {
  indicateurId: string
  individuId: string
  /** Combinaisons affichées : la période se lit sur leurs valeurs, comme le graphique. */
  series: ReadonlyArray<EvolutionSerie>
  chosenPeriod: EvolutionPeriod | null
  onPeriodChange: (period: EvolutionPeriod) => void
}) {
  const labelId = useId()
  // Les lectures du graphique et du tableau : le cache est partagé.
  const results = useSuspenseQueries({
    queries: series.map((serie) =>
      indicateurValeursQueryOptions(indicateurId, individuId, serie.modalites),
    ),
  })
  const valeurs = results.flatMap((result) => result.data.items)
  const bounds = monthBoundsOf(valeurs)
  // Sans valeur, une période se lirait depuis le mois courant : une plage qui ne
  // correspond à rien de ce que montre la carte.
  if (bounds.latest === undefined) return null
  const period = resolvePeriod({ chosenPeriod, valeurs })

  return (
    <div className="flex items-center gap-3">
      <span id={labelId} className="text-ui font-medium">
        Période
      </span>
      <SegmentedControl
        aria-labelledby={labelId}
        value={period}
        onValueChange={onPeriodChange}
        options={PERIOD_OPTIONS}
      />
      <span className="text-ui text-text-muted tabular-nums">
        {formatMonthRange(resolvePeriodRange({ period, bounds }))}
      </span>
    </div>
  )
}
