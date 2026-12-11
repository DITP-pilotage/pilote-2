import { describe, expect, it } from 'vitest'

import {
  countSituations,
  hasSituationFilter,
  type IndicateurSituation,
  matchesSituationFilters,
  type SituationFilters,
} from './situation'

const compromis: IndicateurSituation = { confiance: 'OBJECTIF_COMPROMIS', alertes: [] }
const securise: IndicateurSituation = { confiance: 'OBJECTIF_SECURISE', alertes: [] }
const nonRenseigne: IndicateurSituation = { confiance: 'NON_RENSEIGNE', alertes: [] }
const compromisDefavorable: IndicateurSituation = {
  confiance: 'OBJECTIF_COMPROMIS',
  alertes: ['EVOLUTION_DEFAVORABLE'],
}
const securiseDefavorable: IndicateurSituation = {
  confiance: 'OBJECTIF_SECURISE',
  alertes: ['EVOLUTION_DEFAVORABLE'],
}

const NO_FILTER: SituationFilters = { confiances: [], alertes: [] }

describe.concurrent('matchesSituationFilters', () => {
  it('retient tout indicateur sans filtre', () => {
    expect(matchesSituationFilters({ situation: securise, filters: NO_FILTER })).toBe(true)
  })

  it("retient l'une ou l'autre des confiances sélectionnées", () => {
    const filters = { ...NO_FILTER, confiances: ['OBJECTIF_COMPROMIS', 'NON_RENSEIGNE'] } as const
    expect(matchesSituationFilters({ situation: compromis, filters })).toBe(true)
    expect(matchesSituationFilters({ situation: nonRenseigne, filters })).toBe(true)
    expect(matchesSituationFilters({ situation: securise, filters })).toBe(false)
  })

  it('retient un indicateur qui lève une alerte sélectionnée', () => {
    const filters = { ...NO_FILTER, alertes: ['EVOLUTION_DEFAVORABLE'] } as const
    expect(matchesSituationFilters({ situation: compromisDefavorable, filters })).toBe(true)
    expect(matchesSituationFilters({ situation: compromis, filters })).toBe(false)
  })

  it('exige une confiance et une alerte sélectionnées à la fois', () => {
    const filters = {
      confiances: ['OBJECTIF_COMPROMIS'],
      alertes: ['EVOLUTION_DEFAVORABLE'],
    } as const
    expect(matchesSituationFilters({ situation: compromisDefavorable, filters })).toBe(true)
    expect(matchesSituationFilters({ situation: securiseDefavorable, filters })).toBe(false)
    expect(matchesSituationFilters({ situation: compromis, filters })).toBe(false)
  })
})

describe.concurrent('matchesSituationFilters : alertes', () => {
  it("retient l'une ou l'autre des alertes sélectionnées", () => {
    const filters = { ...NO_FILTER, alertes: ['EVOLUTION_DEFAVORABLE', 'CIBLE_MANQUANTE'] } as const
    const sansCible: IndicateurSituation = {
      confiance: 'NON_RENSEIGNE',
      alertes: ['CIBLE_MANQUANTE'],
    }
    expect(matchesSituationFilters({ situation: sansCible, filters })).toBe(true)
    expect(matchesSituationFilters({ situation: compromisDefavorable, filters })).toBe(true)
    expect(matchesSituationFilters({ situation: securise, filters })).toBe(false)
  })
})

describe.concurrent('hasSituationFilter', () => {
  it('dit si une confiance ou une alerte est sélectionnée', () => {
    expect(hasSituationFilter(NO_FILTER)).toBe(false)
    expect(hasSituationFilter({ ...NO_FILTER, confiances: ['NON_RENSEIGNE'] })).toBe(true)
    expect(hasSituationFilter({ ...NO_FILTER, alertes: ['EVOLUTION_DEFAVORABLE'] })).toBe(true)
  })
})

describe.concurrent('countSituations', () => {
  it('compte chaque confiance et chaque alerte, zéro compris', () => {
    expect(
      countSituations({
        situations: [compromisDefavorable, nonRenseigne, nonRenseigne],
        filters: NO_FILTER,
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
      alertes: { EVOLUTION_DEFAVORABLE: 1, CIBLE_MANQUANTE: 0 },
    })
  })

  it('garde la répartition quand des confiances sont sélectionnées', () => {
    const situations = [compromis, securise]
    expect(
      countSituations({ situations, filters: { ...NO_FILTER, confiances: ['OBJECTIF_COMPROMIS'] } })
        .confiances,
    ).toEqual(countSituations({ situations, filters: NO_FILTER }).confiances)
  })

  it('restreint la répartition aux alertes sélectionnées', () => {
    const counts = countSituations({
      situations: [compromisDefavorable, securise, nonRenseigne],
      filters: { ...NO_FILTER, alertes: ['EVOLUTION_DEFAVORABLE'] },
    })
    expect(counts.confiances).toMatchObject({
      OBJECTIF_COMPROMIS: 1,
      OBJECTIF_SECURISE: 0,
      NON_RENSEIGNE: 0,
    })
    expect(counts.total).toBe(3)
  })

  it('restreint les alertes aux confiances sélectionnées, pas aux alertes sélectionnées', () => {
    const situations = [compromisDefavorable, securiseDefavorable]
    expect(
      countSituations({
        situations,
        filters: { confiances: ['OBJECTIF_COMPROMIS'], alertes: ['EVOLUTION_DEFAVORABLE'] },
      }).alertes,
    ).toEqual({ EVOLUTION_DEFAVORABLE: 1, CIBLE_MANQUANTE: 0 })
  })
})
