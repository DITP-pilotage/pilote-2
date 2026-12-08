import { type ValeursRemarquablesContributionApiModel } from '@pilote/kpilote-shared/valeurAvancement'
import { describe, expect, it } from 'vitest'

import { buildReglette } from '@/components/indicateurs/reglette'

const contribution = ({
  individu,
  valeur,
}: {
  individu: string
  valeur: number
}): ValeursRemarquablesContributionApiModel => ({
  individu,
  valeur,
  date: '2025-12-01',
  source: 'saisie',
})

const TROIS_REGIONS = [
  contribution({ individu: 'IND-1', valeur: 18.24 }),
  contribution({ individu: 'IND-2', valeur: 118.2 }),
  contribution({ individu: 'IND-3', valeur: 276.83 }),
]

describe('buildReglette', () => {
  it("situe l'individu et la médiane entre le minimum et le maximum", () => {
    const reglette = buildReglette({
      contributions: [
        contribution({ individu: 'IND-1', valeur: 0 }),
        contribution({ individu: 'IND-2', valeur: 25 }),
        contribution({ individu: 'IND-3', valeur: 100 }),
      ],
      min: 0,
      max: 100,
      mediane: 50,
      individuId: 'IND-2',
    })

    expect(reglette).toEqual({
      min: 0,
      max: 100,
      mediane: { valeur: 50, position: 0.5 },
      position: 0.25,
    })
  })

  it.each([
    { cas: 'au minimum', individuId: 'IND-1', position: 0 },
    { cas: 'au maximum', individuId: 'IND-3', position: 1 },
  ])("pose le point sur le repère d'un individu $cas", ({ individuId, position }) => {
    const reglette = buildReglette({
      contributions: TROIS_REGIONS,
      min: 18.24,
      max: 276.83,
      mediane: 118.2,
      individuId,
    })

    expect(reglette?.position).toBe(position)
  })

  it('pose le point sur le repère de la médiane quand la valeur lui est égale', () => {
    const reglette = buildReglette({
      contributions: TROIS_REGIONS,
      min: 18.24,
      max: 276.83,
      mediane: 118.2,
      individuId: 'IND-2',
    })

    expect(reglette?.position).toBe(reglette?.mediane?.position)
  })

  it("étale des valeurs proches sur toute la largeur de l'axe", () => {
    const reglette = buildReglette({
      contributions: [
        contribution({ individu: 'IND-1', valeur: 18.24 }),
        contribution({ individu: 'IND-2', valeur: 18.29 }),
      ],
      min: 18.24,
      max: 18.29,
      mediane: 18.265,
      individuId: 'IND-2',
    })

    expect(reglette?.position).toBe(1)
    expect(reglette?.mediane?.position).toBeCloseTo(0.5)
  })

  it("place tout au milieu quand les individus ont la même valeur, sans créer d'écart", () => {
    const reglette = buildReglette({
      contributions: [
        contribution({ individu: 'IND-1', valeur: 42 }),
        contribution({ individu: 'IND-2', valeur: 42 }),
      ],
      min: 42,
      max: 42,
      mediane: 42,
      individuId: 'IND-1',
    })

    expect(reglette).toEqual({
      min: 42,
      max: 42,
      mediane: { valeur: 42, position: 0.5 },
      position: 0.5,
    })
  })

  it('reste sans repère de médiane quand elle manque', () => {
    const reglette = buildReglette({
      contributions: TROIS_REGIONS,
      min: 18.24,
      max: 276.83,
      mediane: null,
      individuId: 'IND-2',
    })

    expect(reglette?.mediane).toBeNull()
  })

  it('est indisponible quand un seul individu a une valeur', () => {
    const reglette = buildReglette({
      contributions: [contribution({ individu: 'IND-1', valeur: 42 })],
      min: 42,
      max: 42,
      mediane: 42,
      individuId: 'IND-1',
    })

    expect(reglette).toBeNull()
  })

  it("est indisponible quand aucun individu n'a de valeur", () => {
    const reglette = buildReglette({
      contributions: [],
      min: null,
      max: null,
      mediane: null,
      individuId: 'IND-1',
    })

    expect(reglette).toBeNull()
  })

  it("est indisponible quand l'individu observé n'a pas de valeur", () => {
    const reglette = buildReglette({
      contributions: TROIS_REGIONS,
      min: 18.24,
      max: 276.83,
      mediane: 118.2,
      individuId: 'IND-SANS-VALEUR',
    })

    expect(reglette).toBeNull()
  })
})
