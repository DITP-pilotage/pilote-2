import { describe, expect, it } from 'vitest'

import {
  buildIndividusTree,
  groupVisibleIdsByParent,
  listPathIds,
  listVisibleIndividus,
  MAX_SIBLING_INDIVIDUS,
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

  it('se réduit à l’individu choisi quand la hiérarchie ne le contient pas', () => {
    const resolved = resolveIndividusTree({ tree: buildIndividusTree([]), individu })

    expect(resolved.roots).toEqual(['DEPT-01'])
    expect(resolved.nodes.size).toBe(1)
  })

  it('se réduit à l’individu choisi quand les racines sont trop nombreuses', () => {
    const communes = Array.from({ length: MAX_SIBLING_INDIVIDUS + 1 }, (_, index) => ({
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

  it('s’arrête sur un cycle de parents', () => {
    const cycle = buildIndividusTree([
      { id: 'A', nom: 'A', parents: ['B'] },
      { id: 'B', nom: 'B', parents: ['A'] },
    ])

    expect(listPathIds({ tree: cycle, id: 'A' })).toEqual(['A', 'B'])
  })
})

describe('listVisibleIndividus', () => {
  it('déroule la hiérarchie en s’arrêtant aux individus repliés', () => {
    const pathIds = new Set(listPathIds({ tree, id: 'DEPT-01' }))

    const visibleIndividus = listVisibleIndividus({
      tree,
      isOpen: (id) => pathIds.has(id),
      pathIds,
    })

    expect(
      visibleIndividus.map(({ id, depth, kind, isOpen }) => ({ id, depth, kind, isOpen })),
    ).toEqual([
      { id: 'NAT-FR', depth: 0, kind: 'tous', isOpen: true },
      { id: 'REG-84', depth: 1, kind: 'parente', isOpen: true },
      { id: 'DEPT-01', depth: 2, kind: 'feuille', isOpen: null },
      { id: 'DEPT-03', depth: 2, kind: 'feuille', isOpen: null },
      { id: 'REG-11', depth: 1, kind: 'parente', isOpen: false },
    ])
  })

  it('ne déplie pas une fratrie trop nombreuse, mais y garde l’individu choisi', () => {
    const communes = Array.from({ length: MAX_SIBLING_INDIVIDUS + 1 }, (_, index) => ({
      id: `COM-${index}`,
      nom: `Commune ${index}`,
      parents: ['DEPT-01'],
    }))
    const large = buildIndividusTree([{ id: 'DEPT-01', nom: 'Ain', parents: [] }, ...communes])
    const ain = { id: 'DEPT-01', nom: 'Ain', depth: 0, parent: null, kind: 'tous', isOpen: null }

    expect(
      listVisibleIndividus({ tree: large, isOpen: () => true, pathIds: new Set(['DEPT-01']) }),
    ).toEqual([ain])
    expect(
      listVisibleIndividus({
        tree: large,
        isOpen: () => true,
        pathIds: new Set(listPathIds({ tree: large, id: 'COM-7' })),
      }),
    ).toEqual([
      ain,
      { id: 'COM-7', nom: 'Commune 7', depth: 1, parent: 'DEPT-01', kind: 'feuille', isOpen: null },
    ])
  })

  it('ne marque « Tous » qu’une racine unique', () => {
    const regions = buildIndividusTree(individus.filter((individu) => individu.id !== 'NAT-FR'))

    const kinds = listVisibleIndividus({ tree: regions, isOpen: () => false, pathIds: new Set() })

    expect(kinds.map(({ id, kind }) => ({ id, kind }))).toEqual([
      { id: 'REG-84', kind: 'parente' },
      { id: 'REG-11', kind: 'parente' },
    ])
  })
})

describe('groupVisibleIdsByParent', () => {
  it('regroupe les individus affichés par fratrie', () => {
    const visibleIndividus = listVisibleIndividus({
      tree,
      isOpen: () => true,
      pathIds: new Set(),
    })

    expect(groupVisibleIdsByParent(visibleIndividus)).toEqual([
      ['NAT-FR'],
      ['REG-84', 'REG-11'],
      ['DEPT-01', 'DEPT-03'],
      ['DEPT-75'],
    ])
  })
})
