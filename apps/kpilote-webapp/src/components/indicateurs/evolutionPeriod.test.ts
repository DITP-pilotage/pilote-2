import { Temporal } from '@js-temporal/polyfill'
import { describe, expect, it } from 'vitest'

import {
  findPeriodPreset,
  formatMonthRange,
  isMonthInRange,
  rangeOfZoom,
  resolvePeriodRange,
} from '@/components/indicateurs/evolutionPeriod'

const month = (iso: string): Temporal.PlainDate => Temporal.PlainDate.from(iso)
const toMonth = (iso: string) => ({ bucket: month(iso), key: iso })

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

  it('« 3 ans » couvre trente-sept mois jusqu’à la dernière valeur', () => {
    expect(keysOf(resolvePeriodRange({ period: 'THREE_YEARS', bounds }))).toEqual({
      start: '2022-12-01',
      end: '2025-12-01',
    })
  })

  it('« Tout » va de la première à la dernière valeur', () => {
    expect(keysOf(resolvePeriodRange({ period: 'ALL', bounds }))).toEqual({
      start: '2021-06-01',
      end: '2025-12-01',
    })
  })

  it('rend telle quelle une plage choisie au curseur', () => {
    const range = { start: month('2023-01-01'), end: month('2023-06-01') }

    expect(resolvePeriodRange({ period: range, bounds })).toBe(range)
  })
})

describe('findPeriodPreset', () => {
  it('reconnaît un préréglage dans une plage choisie au curseur', () => {
    const range = { start: month('2024-12-01'), end: month('2025-12-01') }

    expect(findPeriodPreset({ period: range, bounds })).toBe('ONE_YEAR')
  })

  it('ne sélectionne rien pour une plage qui ne correspond à aucun préréglage', () => {
    const range = { start: month('2023-01-01'), end: month('2023-06-01') }

    expect(findPeriodPreset({ period: range, bounds })).toBeNull()
  })
})

describe('isMonthInRange', () => {
  const range = { start: month('2025-01-01'), end: month('2025-03-01') }

  it('inclut les deux bornes', () => {
    expect(isMonthInRange({ month: toMonth('2025-01-01'), range })).toBe(true)
    expect(isMonthInRange({ month: toMonth('2025-03-01'), range })).toBe(true)
  })

  it('exclut les mois hors de la plage', () => {
    expect(isMonthInRange({ month: toMonth('2024-12-01'), range })).toBe(false)
    expect(isMonthInRange({ month: toMonth('2025-04-01'), range })).toBe(false)
  })
})

describe('formatMonthRange', () => {
  it('écrit la plage au format mois/année', () => {
    expect(formatMonthRange({ start: month('2024-12-01'), end: month('2025-12-01') })).toBe(
      '12/2024 → 12/2025',
    )
  })
})

describe('rangeOfZoom', () => {
  it('traduit les rangs du zoom en mois', () => {
    const months = [toMonth('2025-01-01'), toMonth('2025-02-01'), toMonth('2025-03-01')]

    const range = rangeOfZoom({ months, zoom: { startIndex: 1, endIndex: 2 } })

    expect(range && keysOf(range)).toEqual({ start: '2025-02-01', end: '2025-03-01' })
  })
})
