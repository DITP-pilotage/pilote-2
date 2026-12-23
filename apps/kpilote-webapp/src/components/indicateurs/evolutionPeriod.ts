import { type ValeurDateApiModel } from '@pilote/kpilote-shared/valeurAvancement'

import {
  countMonthsWithValeur,
  currentMonth,
  monthBoundsOf,
  type MonthBounds,
  type MonthRange,
} from '@/components/indicateurs/MonthlySeries'
import { formatMonthYearNumericFr } from '@/lib/format'

// Les périodes du graphique d'évolution, de la plus courte à la plus longue.
export const EVOLUTION_PERIODS = ['THREE_MONTHS', 'SIX_MONTHS', 'ONE_YEAR', 'ALL'] as const
export type EvolutionPeriod = (typeof EVOLUTION_PERIODS)[number]

const DEFAULT_EVOLUTION_PERIOD: EvolutionPeriod = 'SIX_MONTHS'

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

const MIN_MONTHS_FOR_CURVE = 2

// La période affichée : celle que l'utilisateur a choisie ou, à défaut, « 6 mois ». Un
// indicateur saisi une fois par an n'y montrerait qu'un point : on ouvre alors sur la
// première période plus longue qui trace une évolution. Une valeur unique n'en trace aucune.
export const resolvePeriod = ({
  chosenPeriod,
  valeurs,
}: {
  /** Null tant que l'utilisateur n'a rien choisi. */
  chosenPeriod: EvolutionPeriod | null
  valeurs: ReadonlyArray<ValeurDateApiModel>
}): EvolutionPeriod => {
  if (chosenPeriod !== null) return chosenPeriod
  const bounds = monthBoundsOf(valeurs)
  const candidates = EVOLUTION_PERIODS.slice(EVOLUTION_PERIODS.indexOf(DEFAULT_EVOLUTION_PERIOD))
  const showsCurve = (period: EvolutionPeriod): boolean =>
    countMonthsWithValeur({ valeurs, range: resolvePeriodRange({ period, bounds }) }) >=
    MIN_MONTHS_FOR_CURVE
  return candidates.find(showsCurve) ?? DEFAULT_EVOLUTION_PERIOD
}

// « 12/2024 → 12/2025 »
export const formatMonthRange = (range: MonthRange): string =>
  `${formatMonthYearNumericFr(range.start)} → ${formatMonthYearNumericFr(range.end)}`
