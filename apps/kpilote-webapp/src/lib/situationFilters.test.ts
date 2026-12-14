import { describe, expect, it } from 'vitest'

import {
  NO_SITUATION_FILTER,
  readSituationFilters,
  toggleConfiance,
  writeSituationFilters,
} from '@/lib/situationFilters'

describe.concurrent('situationFilters', () => {
  it("lit les confiances de l'URL et ignore les valeurs inconnues", () => {
    expect(readSituationFilters({ confiances: 'NON_RENSEIGNE,INCONNU' })).toEqual({
      confiances: ['NON_RENSEIGNE'],
    })
    expect(readSituationFilters({})).toEqual(NO_SITUATION_FILTER)
  })

  it('ajoute puis retire une confiance', () => {
    const added = toggleConfiance({ filters: NO_SITUATION_FILTER, confiance: 'OBJECTIF_COMPROMIS' })
    expect(added).toEqual({ confiances: ['OBJECTIF_COMPROMIS'] })
    expect(toggleConfiance({ filters: added, confiance: 'OBJECTIF_COMPROMIS' })).toEqual(
      NO_SITUATION_FILTER,
    )
  })

  it("écrit les confiances dans l'ordre des catégories, et rien sans filtre", () => {
    expect(writeSituationFilters({ confiances: ['NON_RENSEIGNE', 'OBJECTIF_COMPROMIS'] })).toEqual({
      confiances: 'OBJECTIF_COMPROMIS,NON_RENSEIGNE',
    })
    expect(writeSituationFilters(NO_SITUATION_FILTER)).toEqual({ confiances: undefined })
  })
})
