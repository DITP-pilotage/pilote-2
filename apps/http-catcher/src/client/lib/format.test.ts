import { formatCount, formatShare } from '@/client/lib/format'

const withPlainSpaces = (text: string): string => text.replaceAll(/\s/g, ' ')

describe('formatCount', () => {
  it('sépare les milliers à la française', () => {
    expect(withPlainSpaces(formatCount(1284))).toBe('1 284')
  })
})

describe('formatShare', () => {
  it('rend la part en pourcentage entier', () => {
    expect(withPlainSpaces(formatShare({ part: 2, total: 3 }))).toBe('67 %')
  })

  it('rend un tiret quand le total est nul', () => {
    expect(formatShare({ part: 0, total: 0 })).toBe('-')
  })
})
