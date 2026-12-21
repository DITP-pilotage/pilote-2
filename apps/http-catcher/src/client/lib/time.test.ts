import { bucketRangeOf, formatBucketTime } from '@/client/lib/time'

describe('formatBucketTime', () => {
  it('écrit les secondes pour une tranche de moins d’une minute', () => {
    const label = formatBucketTime({ isoDate: '2026-12-21T12:00:05.000Z', bucketSeconds: 5 })

    expect(label).toMatch(/^\d{2}:\d{2}:05$/)
  })

  it('s’arrête aux minutes pour une tranche d’une minute ou plus', () => {
    const label = formatBucketTime({ isoDate: '2026-12-21T12:15:00.000Z', bucketSeconds: 900 })

    expect(label).toMatch(/^\d{2}:15$/)
  })
})

describe('bucketRangeOf', () => {
  it("rend l'intervalle couvert par une tranche", () => {
    expect(bucketRangeOf({ start: '2026-12-21T12:00:05.000Z', bucketSeconds: 5 })).toEqual({
      from: '2026-12-21T12:00:05.000Z',
      to: '2026-12-21T12:00:10.000Z',
    })
  })
})
