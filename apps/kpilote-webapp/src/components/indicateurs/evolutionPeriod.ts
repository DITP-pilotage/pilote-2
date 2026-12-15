import {
  currentMonth,
  type MonthBounds,
  type MonthRange,
} from '@/components/indicateurs/MonthlySeries'
import { formatMonthYearNumericFr } from '@/lib/format'

// La période affichée par le graphique d'évolution.
export const EVOLUTION_PERIODS = ['THREE_MONTHS', 'SIX_MONTHS', 'ONE_YEAR', 'ALL'] as const
export type EvolutionPeriod = (typeof EVOLUTION_PERIODS)[number]

export const DEFAULT_EVOLUTION_PERIOD: EvolutionPeriod = 'SIX_MONTHS'

export const LABEL_BY_EVOLUTION_PERIOD: Record<EvolutionPeriod, string> = {
  THREE_MONTHS: '3 mois',
  SIX_MONTHS: '6 mois',
  ONE_YEAR: '1 an',
  ALL: 'Tout',
}

// Un mois de plus que la durée : un indicateur saisi une fois par an montre deux valeurs
// sur « 1 an », celle de décembre 2024 et celle de décembre 2025.
const MONTHS_BY_PERIOD: Record<Exclude<EvolutionPeriod, 'ALL'>, number> = {
  THREE_MONTHS: 4,
  SIX_MONTHS: 7,
  ONE_YEAR: 13,
}

// Une période se lit depuis la dernière valeur connue, ou depuis le mois courant à défaut.
export const resolvePeriodRange = ({
  period,
  bounds,
}: {
  period: EvolutionPeriod
  bounds: MonthBounds
}): MonthRange => {
  const end = bounds.latest ?? currentMonth()
  if (period === 'ALL') return { start: bounds.earliest ?? end, end }
  return { start: end.subtract({ months: MONTHS_BY_PERIOD[period] - 1 }), end }
}

// « 12/2024 → 12/2025 »
export const formatMonthRange = (range: MonthRange): string =>
  `${formatMonthYearNumericFr(range.start)} → ${formatMonthYearNumericFr(range.end)}`
