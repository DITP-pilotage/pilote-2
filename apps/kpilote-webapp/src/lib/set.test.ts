import { describe, expect, it } from 'vitest'

import { toggleIn } from '@/lib/set'

describe('toggleIn', () => {
  it('ajoute puis retire une valeur', () => {
    const once = toggleIn({ set: new Set<string>(), value: 'A' })

    expect([...once]).toEqual(['A'])
    expect([...toggleIn({ set: once, value: 'A' })]).toEqual([])
  })
})
