import { describe, expect, it } from 'vitest'

import {
  readSituationFilters,
  toggleConfiance,
  writeSituationFilters,
} from '@/lib/situationFilters'

const NO_FILTER = { confiances: [] }

describe.concurrent('situationFilters', () => {
  it("lit les confiances de l'URL et ignore les valeurs inconnues", () => {
    expect(readSituationFilters({ confiances: 'NON_RENSEIGNE,INCONNU' })).toEqual({
      confiances: ['NON_RENSEIGNE'],
    })
    expect(readSituationFilters({})).toEqual(NO_FILTER)
  })

  it('ajoute puis retire une confiance', () => {
    const ajoute = toggleConfiance({ filters: NO_FILTER, confiance: 'OBJECTIF_COMPROMIS' })
    expect(ajoute).toEqual({ confiances: ['OBJECTIF_COMPROMIS'] })
    expect(toggleConfiance({ filters: ajoute, confiance: 'OBJECTIF_COMPROMIS' })).toEqual(NO_FILTER)
  })

  it("écrit les confiances dans l'ordre des catégories, et rien sans filtre", () => {
    expect(writeSituationFilters({ confiances: ['NON_RENSEIGNE', 'OBJECTIF_COMPROMIS'] })).toEqual({
      confiances: 'OBJECTIF_COMPROMIS,NON_RENSEIGNE',
    })
    expect(writeSituationFilters(NO_FILTER)).toEqual({ confiances: undefined })
  })
})
