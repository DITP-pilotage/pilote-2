import { describe, expect, it } from 'vitest'

import { type AxeCibles, listCandidatsAxe, matchLibellesAxe } from './niveauxAxe'

const modalites: AxeCibles['modalites'] = [
  { id: 'AGE-15-19', nom: '15-19 ans', parent: 'AGE-JEUNES' },
  { id: 'AGE-20-24', nom: '20-24 ans', parent: 'AGE-JEUNES' },
  { id: 'AGE-JEUNES', nom: 'Jeunes', parent: null },
  { id: 'AGE-SENIORS', nom: 'Seniors', parent: null },
]

const axeSansCalcul: AxeCibles = { id: 'AXE-AGE', nom: 'Âge', fonction: 'NONE', modalites }
const axeCalcule: AxeCibles = { ...axeSansCalcul, fonction: 'SUM' }

describe('listCandidatsAxe', () => {
  it('propose « Tous » puis l’arbre des modalités sur un axe sans calcul', () => {
    expect(
      listCandidatsAxe(axeSansCalcul).map(({ id, profondeur }) => ({ id, profondeur })),
    ).toEqual([
      { id: '*', profondeur: 0 },
      { id: 'AGE-JEUNES', profondeur: 0 },
      { id: 'AGE-15-19', profondeur: 1 },
      { id: 'AGE-20-24', profondeur: 1 },
      { id: 'AGE-SENIORS', profondeur: 0 },
    ])
  })

  it('ne propose que les feuilles sur un axe calculé', () => {
    expect(listCandidatsAxe(axeCalcule).map(({ id }) => id)).toEqual([
      'AGE-15-19',
      'AGE-20-24',
      'AGE-SENIORS',
    ])
  })
})

describe('matchLibellesAxe', () => {
  it('rapproche « Tous », « Total » et « Ensemble » de la marginale sur un axe sans calcul', () => {
    const { rapprochements } = matchLibellesAxe({
      libelles: ['Tous', 'TOTAL', 'ensemble'],
      axe: axeSansCalcul,
    })
    expect(rapprochements).toEqual({
      Tous: { statut: 'RESOLU', publicId: '*', par: 'EXACT' },
      TOTAL: { statut: 'RESOLU', publicId: '*', par: 'EXACT' },
      ensemble: { statut: 'RESOLU', publicId: '*', par: 'EXACT' },
    })
  })

  it('rapproche une modalité parente sur un axe sans calcul', () => {
    const { rapprochements } = matchLibellesAxe({ libelles: ['Jeunes'], axe: axeSansCalcul })
    expect(rapprochements).toEqual({
      Jeunes: { statut: 'RESOLU', publicId: 'AGE-JEUNES', par: 'EXACT' },
    })
  })

  it('signale un niveau calculé sur un axe qui le calcule', () => {
    const { rapprochements, restants } = matchLibellesAxe({
      libelles: ['Jeunes', 'Total', '15-19 ans'],
      axe: axeCalcule,
    })
    expect(rapprochements).toEqual({
      Jeunes: { statut: 'NIVEAU_CALCULE', publicId: 'AGE-JEUNES' },
      Total: { statut: 'NIVEAU_CALCULE', publicId: '*' },
      '15-19 ans': { statut: 'RESOLU', publicId: 'AGE-15-19', par: 'EXACT' },
    })
    expect(restants).toEqual([])
  })

  it('laisse une modalité nommée « Total » l’emporter sur l’alias de « Tous »', () => {
    const axe: AxeCibles = {
      ...axeSansCalcul,
      modalites: [...modalites, { id: 'AGE-TOTAL', nom: 'Total', parent: null }],
    }
    const { rapprochements } = matchLibellesAxe({ libelles: ['Total'], axe })
    expect(rapprochements).toEqual({
      Total: { statut: 'RESOLU', publicId: 'AGE-TOTAL', par: 'EXACT' },
    })
  })

  it('ne rapproche pas « * » de la marginale', () => {
    expect(matchLibellesAxe({ libelles: ['*'], axe: axeSansCalcul }).restants).toEqual(['*'])
  })
})
