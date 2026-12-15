import { describe, expect, it } from 'vitest'

import {
  ALERTE_INDICATEURS_LIMIT,
  countSituations,
  hasSituationFilter,
  type IndicateurSituation,
  matchesSituationFilters,
  type SituationFilters,
} from './situation'

const compromis: IndicateurSituation = {
  indicateur: { id: 'IND-C', nom: 'compromis' },
  confiance: 'OBJECTIF_COMPROMIS',
  alertes: [],
}
const securise: IndicateurSituation = {
  indicateur: { id: 'IND-S', nom: 'securise' },
  confiance: 'OBJECTIF_SECURISE',
  alertes: [],
}
const nonRenseigne: IndicateurSituation = {
  indicateur: { id: 'IND-N', nom: 'nonRenseigne' },
  confiance: 'NON_RENSEIGNE',
  alertes: [],
}
const compromisDefavorable: IndicateurSituation = {
  indicateur: { id: 'IND-CD', nom: 'compromisDefavorable' },
  confiance: 'OBJECTIF_COMPROMIS',
  alertes: ['EVOLUTION_DEFAVORABLE'],
}
const securiseDefavorable: IndicateurSituation = {
  indicateur: { id: 'IND-SD', nom: 'securiseDefavorable' },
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

describe.concurrent('countSituations : indicateurs des alertes', () => {
  it('liste par nom les indicateurs de chaque alerte, comme ses compteurs', () => {
    const autre: IndicateurSituation = {
      indicateur: { id: 'IND-A', nom: 'Accueil' },
      confiance: 'NON_RENSEIGNE',
      alertes: ['EVOLUTION_DEFAVORABLE'],
    }
    const counts = countSituations({
      situations: [securiseDefavorable, autre, compromisDefavorable],
      filters: { confiances: ['OBJECTIF_COMPROMIS', 'NON_RENSEIGNE'], alertes: [] },
    })
    expect(counts.alerteIndicateurs.EVOLUTION_DEFAVORABLE).toEqual([
      { id: 'IND-A', nom: 'Accueil' },
      { id: 'IND-CD', nom: 'compromisDefavorable' },
    ])
  })

  it('trie les noms en français : accents et minuscules à leur place', () => {
    const named = (id: string, nom: string): IndicateurSituation => ({
      indicateur: { id, nom },
      confiance: 'NON_RENSEIGNE',
      alertes: ['EVOLUTION_DEFAVORABLE'],
    })
    const counts = countSituations({
      situations: [named('IND-Z', 'Zones'), named('IND-E', 'Écoles'), named('IND-B', 'bornes')],
      filters: NO_FILTER,
    })
    expect(counts.alerteIndicateurs.EVOLUTION_DEFAVORABLE.map(({ nom }) => nom)).toEqual([
      'bornes',
      'Écoles',
      'Zones',
    ])
  })

  it(`s'arrête aux ${ALERTE_INDICATEURS_LIMIT} premiers`, () => {
    const situations = Array.from({ length: ALERTE_INDICATEURS_LIMIT + 3 }, (_, index) => ({
      ...compromisDefavorable,
      indicateur: { id: `IND-${index}`, nom: `Indicateur ${String(index).padStart(2, '0')}` },
    }))
    const counts = countSituations({ situations, filters: NO_FILTER })
    expect(counts.alertes.EVOLUTION_DEFAVORABLE).toBe(ALERTE_INDICATEURS_LIMIT + 3)
    expect(counts.alerteIndicateurs.EVOLUTION_DEFAVORABLE).toHaveLength(ALERTE_INDICATEURS_LIMIT)
  })
})

describe.concurrent('matchesSituationFilters : alertes', () => {
  it("retient l'une ou l'autre des alertes sélectionnées", () => {
    const filters = { ...NO_FILTER, alertes: ['EVOLUTION_DEFAVORABLE', 'CIBLE_MANQUANTE'] } as const
    const withoutCible: IndicateurSituation = {
      indicateur: { id: 'IND-SC', nom: 'withoutCible' },
      confiance: 'NON_RENSEIGNE',
      alertes: ['CIBLE_MANQUANTE'],
    }
    expect(matchesSituationFilters({ situation: withoutCible, filters })).toBe(true)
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
      alerteIndicateurs: {
        EVOLUTION_DEFAVORABLE: [{ id: 'IND-CD', nom: 'compromisDefavorable' }],
        CIBLE_MANQUANTE: [],
      },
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
