import { Temporal } from '@js-temporal/polyfill'
import { describe, expect, it } from 'vitest'

import {
  formatMonthRange,
  resolvePeriod,
  resolvePeriodRange,
} from '@/components/indicateurs/evolutionPeriod'

const month = (iso: string): Temporal.PlainDate => Temporal.PlainDate.from(iso)

const bounds = { earliest: month('2021-06-01'), latest: month('2025-12-01') }

const keysOf = (range: { start: Temporal.PlainDate; end: Temporal.PlainDate }) => ({
  start: range.start.toString(),
  end: range.end.toString(),
})

describe('resolvePeriodRange', () => {
  it('« 1 an » couvre treize mois jusqu’à la dernière valeur, même mois de part et d’autre', () => {
    expect(keysOf(resolvePeriodRange({ period: 'ONE_YEAR', bounds }))).toEqual({
      start: '2024-12-01',
      end: '2025-12-01',
    })
  })

  it('« 3 mois » et « 6 mois » comptent aussi le mois de départ', () => {
    expect(keysOf(resolvePeriodRange({ period: 'THREE_MONTHS', bounds }))).toEqual({
      start: '2025-09-01',
      end: '2025-12-01',
    })
    expect(keysOf(resolvePeriodRange({ period: 'SIX_MONTHS', bounds }))).toEqual({
      start: '2025-06-01',
      end: '2025-12-01',
    })
  })

  it('« Tout » va de la première à la dernière valeur', () => {
    expect(keysOf(resolvePeriodRange({ period: 'ALL', bounds }))).toEqual({
      start: '2021-06-01',
      end: '2025-12-01',
    })
  })
})

describe('resolvePeriod', () => {
  const valeursAt = (...dates: string[]) => dates.map((date) => ({ date, valeur: 1 }))

  it('ouvre sur « 6 mois » quand la période montre au moins deux mois', () => {
    const valeurs = valeursAt('2025-09-30', '2025-12-31')

    expect(resolvePeriod({ chosenPeriod: null, valeurs })).toBe('SIX_MONTHS')
  })

  it('passe à « 1 an » pour un indicateur saisi une fois par an', () => {
    const valeurs = valeursAt('2023-12-31', '2024-12-31', '2025-12-31')

    expect(resolvePeriod({ chosenPeriod: null, valeurs })).toBe('ONE_YEAR')
  })

  it('passe à « Tout » quand les valeurs sont plus espacées', () => {
    const valeurs = valeursAt('2022-12-31', '2025-12-31')

    expect(resolvePeriod({ chosenPeriod: null, valeurs })).toBe('ALL')
  })

  it('compte les mois et non les valeurs : deux saisies du même mois font un point', () => {
    const valeurs = valeursAt('2024-12-31', '2025-12-01', '2025-12-31')

    expect(resolvePeriod({ chosenPeriod: null, valeurs })).toBe('ONE_YEAR')
  })

  it('reste sur « 6 mois » quand aucune période ne trace d’évolution', () => {
    expect(resolvePeriod({ chosenPeriod: null, valeurs: valeursAt('2025-12-31') })).toBe(
      'SIX_MONTHS',
    )
    expect(resolvePeriod({ chosenPeriod: null, valeurs: [] })).toBe('SIX_MONTHS')
  })

  it('respecte le choix de l’utilisateur, même s’il ne montre qu’un point', () => {
    const valeurs = valeursAt('2024-12-31', '2025-12-31')

    expect(resolvePeriod({ chosenPeriod: 'THREE_MONTHS', valeurs })).toBe('THREE_MONTHS')
  })
})

describe('formatMonthRange', () => {
  it('écrit la plage au format mois/année', () => {
    expect(formatMonthRange({ start: month('2024-12-01'), end: month('2025-12-01') })).toBe(
      '12/2024 → 12/2025',
    )
  })
})
