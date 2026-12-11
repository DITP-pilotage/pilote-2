import { describe, expect, it } from 'vitest'

import {
  hasSituationFilter,
  readSituationFilters,
  toggleConfiance,
  writeSituationFilters,
} from '@/lib/situationFilters'

describe.concurrent('situationFilters', () => {
  it("lit les confiances de l'URL et ignore les valeurs inconnues", () => {
    expect(readSituationFilters({ confiances: 'NON_RENSEIGNE,INCONNU' })).toEqual({
      confiances: ['NON_RENSEIGNE'],
    })
    expect(readSituationFilters({})).toEqual({ confiances: [] })
  })

  it('ajoute puis retire une confiance', () => {
    const ajoute = toggleConfiance({ filters: { confiances: [] }, confiance: 'OBJECTIF_COMPROMIS' })
    expect(ajoute).toEqual({ confiances: ['OBJECTIF_COMPROMIS'] })
    expect(toggleConfiance({ filters: ajoute, confiance: 'OBJECTIF_COMPROMIS' })).toEqual({
      confiances: [],
    })
  })

  it("écrit les confiances dans l'ordre des catégories, et rien sans filtre", () => {
    expect(writeSituationFilters({ confiances: ['NON_RENSEIGNE', 'OBJECTIF_COMPROMIS'] })).toEqual({
      confiances: 'OBJECTIF_COMPROMIS,NON_RENSEIGNE',
    })
    expect(writeSituationFilters({ confiances: [] })).toEqual({ confiances: undefined })
  })

  it('dit si un filtre est actif', () => {
    expect(hasSituationFilter({ confiances: [] })).toBe(false)
    expect(hasSituationFilter({ confiances: ['NON_RENSEIGNE'] })).toBe(true)
  })
})
