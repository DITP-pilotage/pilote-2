import { SegmentedControl } from '@pilote/kpilote-ui/SegmentedControl'
import { useSuspenseQueries } from '@tanstack/react-query'
import { useId } from 'react'

import {
  EVOLUTION_PERIOD_PRESETS,
  type EvolutionPeriod,
  type EvolutionPeriodPreset,
  findPeriodPreset,
  formatMonthRange,
  LABEL_BY_EVOLUTION_PERIOD_PRESET,
  resolvePeriodRange,
} from '@/components/indicateurs/evolutionPeriod'
import { type EvolutionSerie } from '@/components/indicateurs/evolutionSeries'
import { monthBoundsOf } from '@/components/indicateurs/MonthlySeries'
import { indicateurValeursQueryOptions } from '@/queries/indicateurs'

const PERIOD_OPTIONS = EVOLUTION_PERIOD_PRESETS.map((preset) => ({
  value: preset,
  label: LABEL_BY_EVOLUTION_PERIOD_PRESET[preset],
}))

export function EvolutionPeriodControl({
  indicateurId,
  individuId,
  series,
  period,
  onPeriodChange,
}: {
  indicateurId: string
  individuId: string
  /** Combinaisons affichées : la période se lit sur leurs valeurs, comme le graphique. */
  series: ReadonlyArray<EvolutionSerie>
  period: EvolutionPeriod
  onPeriodChange: (preset: EvolutionPeriodPreset) => void
}) {
  const labelId = useId()
  // Les lectures du graphique et du tableau : le cache est partagé.
  const valeurs = useSuspenseQueries({
    queries: series.map((serie) =>
      indicateurValeursQueryOptions(indicateurId, individuId, serie.modalites),
    ),
  })
  const bounds = monthBoundsOf(valeurs.flatMap((result) => result.data.items))
  // Sans valeur, une période se lirait depuis le mois courant : une plage qui ne
  // correspond à rien de ce que montre la carte.
  if (bounds.latest === undefined) return null

  return (
    <div className="flex items-center gap-3">
      <span id={labelId} className="text-ui font-medium">
        Période
      </span>
      <SegmentedControl
        aria-labelledby={labelId}
        value={findPeriodPreset({ period, bounds })}
        onValueChange={onPeriodChange}
        options={PERIOD_OPTIONS}
      />
      <span className="text-ui text-text-muted tabular-nums">
        {formatMonthRange(resolvePeriodRange({ period, bounds }))}
      </span>
    </div>
  )
}
