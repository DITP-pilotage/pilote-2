import { describe, expect, it } from 'vitest'

import {
  NO_SITUATION_FILTER,
  readSituationFilters,
  toggleAlerte,
  toggleConfiance,
  writeSituationFilters,
} from '@/lib/situationFilters'

describe.concurrent('situationFilters', () => {
  it("lit les filtres de l'URL et ignore les valeurs inconnues", () => {
    expect(
      readSituationFilters({
        confiances: 'NON_RENSEIGNE,INCONNU',
        alertes: 'EVOLUTION_DEFAVORABLE',
      }),
    ).toEqual({ confiances: ['NON_RENSEIGNE'], alertes: ['EVOLUTION_DEFAVORABLE'] })
    expect(readSituationFilters({})).toEqual(NO_SITUATION_FILTER)
  })

  it('ajoute puis retire une confiance', () => {
    const added = toggleConfiance({ filters: NO_SITUATION_FILTER, confiance: 'OBJECTIF_COMPROMIS' })
    expect(added).toEqual({ ...NO_SITUATION_FILTER, confiances: ['OBJECTIF_COMPROMIS'] })
    expect(toggleConfiance({ filters: added, confiance: 'OBJECTIF_COMPROMIS' })).toEqual(
      NO_SITUATION_FILTER,
    )
  })

  it('ajoute puis retire une alerte', () => {
    const added = toggleAlerte({ filters: NO_SITUATION_FILTER, alerte: 'EVOLUTION_DEFAVORABLE' })
    expect(added).toEqual({ ...NO_SITUATION_FILTER, alertes: ['EVOLUTION_DEFAVORABLE'] })
    expect(toggleAlerte({ filters: added, alerte: 'EVOLUTION_DEFAVORABLE' })).toEqual(
      NO_SITUATION_FILTER,
    )
  })

  it("écrit les filtres dans l'ordre des catégories, et rien sans filtre", () => {
    expect(
      writeSituationFilters({
        confiances: ['NON_RENSEIGNE', 'OBJECTIF_COMPROMIS'],
        alertes: ['CIBLE_MANQUANTE', 'EVOLUTION_DEFAVORABLE'],
      }),
    ).toEqual({
      confiances: 'OBJECTIF_COMPROMIS,NON_RENSEIGNE',
      alertes: 'EVOLUTION_DEFAVORABLE,CIBLE_MANQUANTE',
    })
    expect(writeSituationFilters(NO_SITUATION_FILTER)).toEqual({
      confiances: undefined,
      alertes: undefined,
    })
  })
})
