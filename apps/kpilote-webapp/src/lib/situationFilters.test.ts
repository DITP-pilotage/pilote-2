import { describe, expect, it } from 'vitest'

import {
  readSituationFilters,
  toggleAlerte,
  toggleConfiance,
  writeSituationFilters,
} from '@/lib/situationFilters'

const NO_FILTER = { confiances: [], alertes: [] }

describe.concurrent('situationFilters', () => {
  it("lit les filtres de l'URL et ignore les valeurs inconnues", () => {
    expect(
      readSituationFilters({
        confiances: 'NON_RENSEIGNE,INCONNU',
        alertes: 'EVOLUTION_DEFAVORABLE',
      }),
    ).toEqual({ confiances: ['NON_RENSEIGNE'], alertes: ['EVOLUTION_DEFAVORABLE'] })
    expect(readSituationFilters({})).toEqual(NO_FILTER)
  })

  it('ajoute puis retire une confiance', () => {
    const ajoute = toggleConfiance({ filters: NO_FILTER, confiance: 'OBJECTIF_COMPROMIS' })
    expect(ajoute).toEqual({ ...NO_FILTER, confiances: ['OBJECTIF_COMPROMIS'] })
    expect(toggleConfiance({ filters: ajoute, confiance: 'OBJECTIF_COMPROMIS' })).toEqual(NO_FILTER)
  })

  it('ajoute puis retire une alerte', () => {
    const ajoute = toggleAlerte({ filters: NO_FILTER, alerte: 'EVOLUTION_DEFAVORABLE' })
    expect(ajoute).toEqual({ ...NO_FILTER, alertes: ['EVOLUTION_DEFAVORABLE'] })
    expect(toggleAlerte({ filters: ajoute, alerte: 'EVOLUTION_DEFAVORABLE' })).toEqual(NO_FILTER)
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
    expect(writeSituationFilters(NO_FILTER)).toEqual({ confiances: undefined, alertes: undefined })
  })
})
