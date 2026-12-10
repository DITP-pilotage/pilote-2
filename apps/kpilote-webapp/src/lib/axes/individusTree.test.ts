import { describe, expect, it } from 'vitest'

import {
  buildIndividusTree,
  groupVisibleIdsByParent,
  listPathIds,
  listVisibleIndividus,
  MAX_INDIVIDUS_PAR_FRATRIE,
  resolveIndividusTree,
} from '@/lib/axes/individusTree'

const individus = [
  { id: 'DEPT-03', nom: 'Allier', parents: ['REG-84'] },
  { id: 'REG-84', nom: 'Auvergne-Rhône-Alpes', parents: ['NAT-FR'] },
  { id: 'NAT-FR', nom: 'France', parents: [] },
  { id: 'DEPT-01', nom: 'Ain', parents: ['REG-84', 'ZONE-EST'] },
  { id: 'REG-11', nom: 'Île-de-France', parents: ['NAT-FR'] },
  { id: 'DEPT-75', nom: 'Paris', parents: ['REG-11'] },
]
const tree = buildIndividusTree(individus)

describe('buildIndividusTree', () => {
  it('range chaque individu sous son premier parent connu, les fratries dans l’ordre alphabétique', () => {
    expect(tree.roots).toEqual(['NAT-FR'])
    expect(tree.nodes.get('NAT-FR')?.children).toEqual(['REG-84', 'REG-11'])
    expect(tree.nodes.get('REG-84')?.children).toEqual(['DEPT-01', 'DEPT-03'])
    expect(tree.nodes.get('DEPT-01')?.parent).toBe('REG-84')
  })

  it('fait une racine d’un individu dont aucun parent n’est dans les référentiels de l’indicateur', () => {
    const departements = buildIndividusTree(
      individus.filter((individu) => individu.id.startsWith('DEPT')),
    )

    expect(departements.roots).toEqual(['DEPT-01', 'DEPT-03', 'DEPT-75'])
  })
})

describe('resolveIndividusTree', () => {
  const individu = { id: 'DEPT-01', nom: 'Ain' }

  it('garde la hiérarchie quand elle contient l’individu choisi', () => {
    expect(resolveIndividusTree({ tree, individu })).toBe(tree)
  })

  it('se réduit à l’individu choisi tant que la hiérarchie n’est pas chargée', () => {
    const resolved = resolveIndividusTree({ tree: buildIndividusTree([]), individu })

    expect(resolved.roots).toEqual(['DEPT-01'])
    expect(resolved.nodes.size).toBe(1)
  })

  it('se réduit à l’individu choisi quand les racines sont trop nombreuses', () => {
    const communes = Array.from({ length: MAX_INDIVIDUS_PAR_FRATRIE + 1 }, (_, index) => ({
      id: `COM-${index}`,
      nom: `Commune ${index}`,
      parents: [],
    }))

    const resolved = resolveIndividusTree({
      tree: buildIndividusTree(communes),
      individu: { id: 'COM-0', nom: 'Commune 0' },
    })

    expect(resolved.roots).toEqual(['COM-0'])
  })
})

describe('listPathIds', () => {
  it('donne l’individu et ses ancêtres', () => {
    expect(listPathIds({ tree, id: 'DEPT-01' })).toEqual(['DEPT-01', 'REG-84', 'NAT-FR'])
    expect(listPathIds({ tree, id: 'INCONNU' })).toEqual([])
  })
})

describe('listVisibleIndividus', () => {
  it('déroule la hiérarchie en s’arrêtant aux individus repliés', () => {
    const path = new Set(listPathIds({ tree, id: 'DEPT-01' }))

    const visibles = listVisibleIndividus({ tree, isOpen: (id) => path.has(id) })

    expect(visibles.map(({ id, depth, kind, isOpen }) => ({ id, depth, kind, isOpen }))).toEqual([
      { id: 'NAT-FR', depth: 0, kind: 'tous', isOpen: true },
      { id: 'REG-84', depth: 1, kind: 'parente', isOpen: true },
      { id: 'DEPT-01', depth: 2, kind: 'feuille', isOpen: null },
      { id: 'DEPT-03', depth: 2, kind: 'feuille', isOpen: null },
      { id: 'REG-11', depth: 1, kind: 'parente', isOpen: false },
    ])
  })

  it('ne déplie pas une fratrie trop nombreuse', () => {
    const communes = Array.from({ length: MAX_INDIVIDUS_PAR_FRATRIE + 1 }, (_, index) => ({
      id: `COM-${index}`,
      nom: `Commune ${index}`,
      parents: ['DEPT-01'],
    }))
    const large = buildIndividusTree([{ id: 'DEPT-01', nom: 'Ain', parents: [] }, ...communes])

    expect(listVisibleIndividus({ tree: large, isOpen: () => true })).toEqual([
      { id: 'DEPT-01', nom: 'Ain', depth: 0, parent: null, kind: 'tous', isOpen: null },
    ])
  })
})

describe('groupVisibleIdsByParent', () => {
  it('regroupe les individus affichés par fratrie', () => {
    const visibles = listVisibleIndividus({ tree, isOpen: () => true })

    expect(groupVisibleIdsByParent(visibles)).toEqual([
      ['NAT-FR'],
      ['REG-84', 'REG-11'],
      ['DEPT-01', 'DEPT-03'],
      ['DEPT-75'],
    ])
  })
})
