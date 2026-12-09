import { describe, expect, it } from 'vitest'

import { formatDate } from './formatDate'

describe.concurrent('formatDate', () => {
  it('écrit la date de Paris au format jour/mois/année', () => {
    expect(formatDate('2026-06-15T10:00:00.000Z')).toBe('15/06/2026')
  })

  it('prend la date de Paris quand UTC est encore la veille', () => {
    expect(formatDate('2026-12-31T23:30:00Z')).toBe('01/01/2027')
  })

  it('écrit un tiret sans date', () => {
    expect(formatDate(null)).toBe('-')
  })
})
