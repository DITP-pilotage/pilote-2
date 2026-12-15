import { describe, expect, it } from 'vitest'

import {
  directionOfDifference,
  displayedDifferenceSign,
  interpretDifference,
  interpretExtremes,
  isUnfavorableVariation,
} from './interpretation'

describe('interpretDifference', () => {
  it.each([
    { difference: 3, sens: 'HAUSSE', expected: 'favorable' },
    { difference: -3, sens: 'HAUSSE', expected: 'unfavorable' },
    { difference: 0, sens: 'HAUSSE', expected: 'neutral' },
    { difference: 3, sens: 'BAISSE', expected: 'unfavorable' },
    { difference: 8 - 10, sens: 'BAISSE', expected: 'favorable' }, // critère du ticket : 10 → 8
    { difference: 0, sens: 'BAISSE', expected: 'neutral' },
  ] as const)('$sens, différence $difference → $expected', ({ difference, sens, expected }) => {
    expect(interpretDifference({ difference, sensSouhaite: sens })).toBe(expected)
  })
})

describe('interpretExtremes', () => {
  it('interprète le maximum et le minimum selon le sens', () => {
    expect(interpretExtremes({ sensSouhaite: 'HAUSSE', sameValue: false })).toEqual({
      max: 'favorable',
      min: 'unfavorable',
    })
    expect(interpretExtremes({ sensSouhaite: 'BAISSE', sameValue: false })).toEqual({
      max: 'unfavorable',
      min: 'favorable',
    })
  })

  it("n'interprète pas deux extrêmes égaux (référentiel à un seul individu)", () => {
    expect(interpretExtremes({ sensSouhaite: 'BAISSE', sameValue: true })).toEqual({
      max: 'neutral',
      min: 'neutral',
    })
  })
})

describe('directionOfDifference', () => {
  it.each([
    { difference: 0.5, expected: 'HAUSSE' },
    { difference: -0.8, expected: 'BAISSE' },
    { difference: 0, expected: 'STABLE' },
  ] as const)('différence $difference → $expected', ({ difference, expected }) => {
    expect(directionOfDifference(difference)).toBe(expected)
  })
})

describe('displayedDifferenceSign', () => {
  it.each([
    { difference: 0.0001, expected: 0 },
    { difference: -0.0001, expected: 0 },
    { difference: -0.8, expected: -1 },
    { difference: 42.75, expected: 1 },
    { difference: 0, expected: 0 },
    { difference: 0.0005, expected: 1 },
    { difference: -3e-13, expected: 0 },
  ])('$difference → $expected', ({ difference, expected }) => {
    expect(displayedDifferenceSign(difference)).toBe(expected)
  })
})

describe('isUnfavorableVariation', () => {
  it.each([
    { variation: 8 - 10, sens: 'HAUSSE', expected: true }, // à la hausse, 10 → 8
    { variation: 10 - 8, sens: 'BAISSE', expected: true }, // à la baisse, 8 → 10
    { variation: 2, sens: 'HAUSSE', expected: false },
    { variation: 0, sens: 'HAUSSE', expected: false },
    { variation: 0.0001, sens: 'BAISSE', expected: false }, // écrit « 0 » : stable
  ] as const)('$sens, variation $variation → $expected', ({ variation, sens, expected }) => {
    expect(isUnfavorableVariation({ variation, sensSouhaite: sens })).toBe(expected)
  })
})
