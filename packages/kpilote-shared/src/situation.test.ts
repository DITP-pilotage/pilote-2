import { describe, expect, it } from 'vitest'

import {
  countSituations,
  hasSituationFilter,
  type IndicateurSituation,
  matchesSituationFilters,
} from './situation'

const compromis: IndicateurSituation = { confiance: 'OBJECTIF_COMPROMIS' }
const securise: IndicateurSituation = { confiance: 'OBJECTIF_SECURISE' }
const nonRenseigne: IndicateurSituation = { confiance: 'NON_RENSEIGNE' }

describe.concurrent('matchesSituationFilters', () => {
  it('retient tout indicateur sans filtre', () => {
    expect(matchesSituationFilters({ situation: securise, filters: { confiances: [] } })).toBe(true)
  })

  it("retient l'une ou l'autre des confiances sélectionnées", () => {
    const filters = { confiances: ['OBJECTIF_COMPROMIS', 'NON_RENSEIGNE'] } as const
    expect(matchesSituationFilters({ situation: compromis, filters })).toBe(true)
    expect(matchesSituationFilters({ situation: nonRenseigne, filters })).toBe(true)
    expect(matchesSituationFilters({ situation: securise, filters })).toBe(false)
  })
})

describe.concurrent('hasSituationFilter', () => {
  it('dit si une confiance est sélectionnée', () => {
    expect(hasSituationFilter({ confiances: [] })).toBe(false)
    expect(hasSituationFilter({ confiances: ['NON_RENSEIGNE'] })).toBe(true)
  })
})

describe.concurrent('countSituations', () => {
  it('compte chaque confiance, zéro compris', () => {
    expect(
      countSituations({
        situations: [compromis, nonRenseigne, nonRenseigne],
        filters: { confiances: [] },
      }),
    ).toEqual({
      total: 3,
      confiances: {
        OBJECTIF_COMPROMIS: 1,
        APPUIS_NECESSAIRE: 0,
        OBJECTIF_ATTEIGNABLE: 0,
        OBJECTIF_SECURISE: 0,
        NON_RENSEIGNE: 2,
      },
    })
  })

  it('garde la répartition quand des confiances sont sélectionnées', () => {
    const situations = [compromis, securise]
    expect(
      countSituations({ situations, filters: { confiances: ['OBJECTIF_COMPROMIS'] } }),
    ).toEqual(countSituations({ situations, filters: { confiances: [] } }))
  })
})
