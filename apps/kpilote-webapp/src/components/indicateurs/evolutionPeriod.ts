import { Temporal } from '@js-temporal/polyfill'

import {
  currentMonth,
  type Month,
  type MonthBounds,
  type MonthRange,
  type MonthZoom,
} from '@/components/indicateurs/MonthlySeries'
import { formatMonthYearNumericFr } from '@/lib/format'

// La période d'évolution est partagée par le graphique et le tableau : un préréglage
// (« 1 an », « 3 ans », « Tout »), ou la plage choisie au curseur du graphique.

export const EVOLUTION_PERIOD_PRESETS = ['ONE_YEAR', 'THREE_YEARS', 'ALL'] as const
export type EvolutionPeriodPreset = (typeof EVOLUTION_PERIOD_PRESETS)[number]

export type EvolutionPeriod = EvolutionPeriodPreset | MonthRange

export const DEFAULT_EVOLUTION_PERIOD: EvolutionPeriodPreset = 'ONE_YEAR'

export const LABEL_BY_EVOLUTION_PERIOD_PRESET: Record<EvolutionPeriodPreset, string> = {
  ONE_YEAR: '1 an',
  THREE_YEARS: '3 ans',
  ALL: 'Tout',
}

// Un mois de plus que la durée : un indicateur saisi une fois par an montre deux valeurs
// sur « 1 an », celle de décembre 2024 et celle de décembre 2025.
const MONTHS_BY_PRESET: Record<Exclude<EvolutionPeriodPreset, 'ALL'>, number> = {
  ONE_YEAR: 13,
  THREE_YEARS: 37,
}

// Une période se lit depuis la dernière valeur connue, ou depuis le mois courant à défaut.
export const resolvePeriodRange = ({
  period,
  bounds,
}: {
  period: EvolutionPeriod
  bounds: MonthBounds
}): MonthRange => {
  if (typeof period !== 'string') return period
  const end = bounds.latest ?? currentMonth()
  if (period === 'ALL') return { start: bounds.earliest ?? end, end }
  return { start: end.subtract({ months: MONTHS_BY_PRESET[period] - 1 }), end }
}

const isSameMonth = (a: Temporal.PlainDate, b: Temporal.PlainDate): boolean => a.equals(b)

// Le préréglage dont la plage est celle affichée : une plage choisie au curseur qui
// retombe sur « 1 an » le resélectionne. `null` : aucun ne correspond.
export const findPeriodPreset = ({
  period,
  bounds,
}: {
  period: EvolutionPeriod
  bounds: MonthBounds
}): EvolutionPeriodPreset | null => {
  if (typeof period === 'string') return period
  return (
    EVOLUTION_PERIOD_PRESETS.find((preset) => {
      const range = resolvePeriodRange({ period: preset, bounds })
      return isSameMonth(range.start, period.start) && isSameMonth(range.end, period.end)
    }) ?? null
  )
}

export const isMonthInRange = ({ month, range }: { month: Month; range: MonthRange }): boolean => {
  const isAfterStart = Temporal.PlainDate.compare(month.bucket, range.start) >= 0
  const isBeforeEnd = Temporal.PlainDate.compare(month.bucket, range.end) <= 0
  return isAfterStart && isBeforeEnd
}

// « 12/2024 → 12/2025 »
export const formatMonthRange = (range: MonthRange): string =>
  `${formatMonthYearNumericFr(range.start)} → ${formatMonthYearNumericFr(range.end)}`

// Plage des mois que montre le zoom du graphique, à partir des rangs qu'il donne.
export const rangeOfZoom = ({
  months,
  zoom,
}: {
  months: ReadonlyArray<Month>
  zoom: MonthZoom
}): MonthRange | null => {
  const start = months[zoom.startIndex]
  const end = months[zoom.endIndex]
  if (start === undefined || end === undefined) return null
  return { start: start.bucket, end: end.bucket }
}
