import { describe, expect, it } from 'vitest'

import { isLocalhostUrl } from '@/lib/url'

describe('isLocalhostUrl', () => {
  it.each([
    'https://http-catcher.localhost/in/kpilote',
    'http://localhost:4800',
    'https://a.b.localhost',
  ])('reconnaît %s comme un hôte localhost', (url) => {
    expect(isLocalhostUrl(url)).toBe(true)
  })

  it.each(['https://stats.beta.gouv.fr', 'https://localhost.example.com', 'https://monlocalhost'])(
    'refuse %s, qui est un hôte distant',
    (url) => {
      expect(isLocalhostUrl(url)).toBe(false)
    },
  )

  it("refuse une valeur qui n'est pas une URL", () => {
    expect(isLocalhostUrl('TBD')).toBe(false)
  })
})
