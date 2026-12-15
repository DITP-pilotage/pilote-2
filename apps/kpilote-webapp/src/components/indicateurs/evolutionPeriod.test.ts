import { Temporal } from '@js-temporal/polyfill'
import { describe, expect, it } from 'vitest'

import { formatMonthRange, resolvePeriodRange } from '@/components/indicateurs/evolutionPeriod'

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

describe('formatMonthRange', () => {
  it('écrit la plage au format mois/année', () => {
    expect(formatMonthRange({ start: month('2024-12-01'), end: month('2025-12-01') })).toBe(
      '12/2024 → 12/2025',
    )
  })
})
