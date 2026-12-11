import { describe, expect, it } from 'vitest'

import { scrollTopToReveal } from '@/lib/scrollWithin'

const area = { scrollTop: 0, clientHeight: 300, stickyTop: 30 }

describe('scrollTopToReveal', () => {
  it('ne bouge pas quand l’élément est déjà visible', () => {
    expect(scrollTopToReveal({ area, target: { offsetTop: 100, height: 40 } })).toBeNull()
  })

  it('amène au milieu de la zone visible un élément situé plus bas', () => {
    // Zone visible sous l'en-tête : 270 px ; l'élément de 40 px y laisse 115 px de chaque côté.
    expect(scrollTopToReveal({ area, target: { offsetTop: 800, height: 40 } })).toBe(655)
  })

  it('compte l’en-tête collé : un élément caché dessous n’est pas visible', () => {
    const scrolled = { ...area, scrollTop: 500 }

    expect(scrollTopToReveal({ area: scrolled, target: { offsetTop: 510, height: 40 } })).toBe(365)
  })

  it('ne remonte pas au-dessus du début de la liste', () => {
    const scrolled = { ...area, scrollTop: 500 }

    expect(scrollTopToReveal({ area: scrolled, target: { offsetTop: 40, height: 40 } })).toBe(0)
  })
})
