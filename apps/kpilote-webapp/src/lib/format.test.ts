import { Temporal } from '@js-temporal/polyfill'
import { describe, expect, it } from 'vitest'

import {
  displayedDifferenceSign,
  formatIsoDateFr,
  formatMoisAnneeLongFr,
  formatMonthShortFr,
  formatMonthYearNumericFr,
  formatMonthYearShortFr,
  formatNumberFrFull,
} from '@/lib/format'

describe('formatMonthShortFr', () => {
  it("écrit le mois seul, sans l'année", () => {
    expect(formatMonthShortFr(Temporal.PlainDate.from('2024-04-01'))).toBe('avr.')
    expect(formatMonthShortFr(Temporal.PlainDate.from('2025-05-01'))).toBe('mai')
  })
})

describe('formatMonthYearNumericFr', () => {
  it("lit une date de l'API comme une date calendaire, sans fuseau", () => {
    expect(formatMonthYearNumericFr('2026-12-01')).toBe('12/2026')
    expect(formatMonthYearNumericFr(Temporal.PlainDate.from('2026-01-01'))).toBe('01/2026')
  })
})

describe('formatMonthYearShortFr', () => {
  it('écrit le mois court et l’année sur deux chiffres', () => {
    expect(formatMonthYearShortFr('2025-03-01')).toBe('mars 25')
  })
})

describe('formatMoisAnneeLongFr', () => {
  it('formate une date ISO en mois-année long fr-FR', () => {
    expect(formatMoisAnneeLongFr('2024-12-01')).toBe('décembre 2024')
    expect(formatMoisAnneeLongFr('2025-06-15')).toBe('juin 2025')
  })
})

describe('displayedDifferenceSign', () => {
  it("lit 0 quand l'affichage arrondit la différence à « 0 »", () => {
    expect(displayedDifferenceSign(0)).toBe(0)
    expect(displayedDifferenceSign(0.0001)).toBe(0)
    expect(displayedDifferenceSign(-3e-13)).toBe(0)
  })

  it("garde le signe d'une différence affichée non nulle", () => {
    expect(displayedDifferenceSign(0.0005)).toBe(1)
    expect(displayedDifferenceSign(-1.3)).toBe(-1)
  })
})

describe('formatIsoDateFr', () => {
  it('affiche une date ISO au format jour/mois/année', () => {
    expect(formatIsoDateFr('2024-03-15')).toBe('15/03/2024')
  })
})

describe('formatNumberFrFull', () => {
  it('garde jusqu’à 6 décimales', () => {
    expect(formatNumberFrFull(0.123456)).toBe(
      new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 6 }).format(0.123456),
    )
  })
})
