import { describe, expect, it } from 'vitest'

import { decimalsOf, parseNombre, roundToSignificantDigits } from './nombre'

describe('roundToSignificantDigits', () => {
  it('arrondit au nombre de chiffres significatifs demandé', () => {
    expect(roundToSignificantDigits({ value: 1678, digits: 1 })).toBe(2000)
    expect(roundToSignificantDigits({ value: 12480.3, digits: 2 })).toBe(12000)
    expect(roundToSignificantDigits({ value: 0.456, digits: 2 })).toBe(0.46)
    expect(roundToSignificantDigits({ value: -437, digits: 1 })).toBe(-400)
  })

  it('laisse zéro tel quel', () => {
    expect(roundToSignificantDigits({ value: 0, digits: 1 })).toBe(0)
  })
})

describe('parseNombre', () => {
  it('garde un nombre natif', () => {
    expect(parseNombre(42)).toBe(42)
    expect(parseNombre(3.14)).toBe(3.14)
  })

  it('lit la virgule décimale', () => {
    expect(parseNombre('3,14')).toBe(3.14)
    expect(parseNombre('-5,5')).toBe(-5.5)
  })

  it('lit les séparateurs de milliers', () => {
    expect(parseNombre('1 234,56')).toBe(1234.56)
    expect(parseNombre('1 000 000')).toBe(1000000)
    expect(parseNombre('1.234,56')).toBe(1234.56)
    expect(parseNombre('1,234.56')).toBe(1234.56)
  })

  it('retire les unités collées', () => {
    expect(parseNombre('12 %')).toBe(12)
    expect(parseNombre('1 500 €')).toBe(1500)
  })

  it('renvoie null pour ce qui n’est pas un nombre', () => {
    expect(parseNombre('')).toBeNull()
    expect(parseNombre(null)).toBeNull()
    expect(parseNombre('n.d.')).toBeNull()
    expect(parseNombre('-')).toBeNull()
    expect(parseNombre(Number.NaN)).toBeNull()
  })
})

describe('decimalsOf', () => {
  it('compte les décimales écrites d’un nombre', () => {
    expect(decimalsOf(62.4)).toBe(1)
    expect(decimalsOf(1347)).toBe(0)
    expect(decimalsOf(0.125)).toBe(3)
  })
})
