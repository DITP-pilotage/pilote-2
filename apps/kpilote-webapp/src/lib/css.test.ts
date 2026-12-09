import { describe, expect, it } from 'vitest'

import { toPercent } from '@/lib/css'

describe('toPercent', () => {
  it('écrit une proportion comme une longueur CSS', () => {
    expect(toPercent(0.25)).toBe('25%')
  })

  it('garde les bornes', () => {
    expect([toPercent(0), toPercent(1)]).toEqual(['0%', '100%'])
  })
})
