import { describe, expect, it } from 'vitest'

import {
  buildFilCommentaires,
  buildFiltresFil,
  emptyTitleOfFil,
  filtreShowing,
} from '@/components/indicateurs/commentaires/filCommentaires'
import { buildCommentaire } from '@/tests/factories/api'

const ancienCommentaire = buildCommentaire({
  id: '0192d4a0-0000-7000-8000-000000000001',
  type: 'DEFAUT',
})
const confiance = buildCommentaire({
  id: '0192d4a0-0000-7000-8000-000000000002',
  type: 'CONFIANCE',
})
const recentCommentaire = buildCommentaire({
  id: '0192d4a0-0000-7000-8000-000000000003',
  type: 'DEFAUT',
})

describe('filtreShowing', () => {
  const publies = [ancienCommentaire, recentCommentaire, confiance]

  it('garde le filtre choisi quand il montre le commentaire demandé', () => {
    expect(filtreShowing({ publies, filtre: 'CONFIANCE', commentaireId: confiance.id })).toBe(
      'CONFIANCE',
    )
  })

  it('revient à tout le fil quand le filtre cache le commentaire demandé', () => {
    expect(filtreShowing({ publies, filtre: 'DEFAUT', commentaireId: confiance.id })).toBe('TOUS')
  })

  it('garde le filtre choisi sans commentaire demandé', () => {
    expect(filtreShowing({ publies, filtre: 'DEFAUT', commentaireId: null })).toBe('DEFAUT')
  })
})

describe('buildFilCommentaires', () => {
  it('mêle les deux types, du plus récent au plus ancien', () => {
    const fil = buildFilCommentaires({
      publies: [ancienCommentaire, recentCommentaire, confiance],
      filtre: 'TOUS',
    })

    expect(fil).toEqual([recentCommentaire, confiance, ancienCommentaire])
  })

  it('ne garde que le type filtré', () => {
    const fil = buildFilCommentaires({
      publies: [ancienCommentaire, recentCommentaire, confiance],
      filtre: 'CONFIANCE',
    })

    expect(fil).toEqual([confiance])
  })
})

describe('buildFiltresFil', () => {
  it("annonce le nombre d'éléments de chaque filtre", () => {
    const filtres = buildFiltresFil([ancienCommentaire, recentCommentaire, confiance])

    expect(filtres).toEqual([
      { value: 'TOUS', label: 'Tous', count: 3 },
      { value: 'CONFIANCE', label: 'Niveaux de confiance', count: 1 },
      { value: 'DEFAUT', label: 'Commentaires', count: 2 },
    ])
  })
})

describe('emptyTitleOfFil', () => {
  it("dit que rien n'est publié quand le fil est vide", () => {
    expect(emptyTitleOfFil({ publies: [], filtre: 'TOUS' })).toBe(
      'Aucun niveau de confiance ni commentaire publié pour le moment.',
    )
  })

  it('nomme le type filtré quand le filtre vide le fil', () => {
    expect(emptyTitleOfFil({ publies: [ancienCommentaire], filtre: 'CONFIANCE' })).toBe(
      'Aucun niveau de confiance publié pour le moment.',
    )
  })
})
