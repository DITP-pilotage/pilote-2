import { type ModaliteKind } from '@pilote/kpilote-shared/modaliteTree'
import { groupBy } from 'es-toolkit'

// La hiérarchie des individus d'un indicateur, pour les mettre en lignes ou en colonnes du
// tableau des valeurs comme les modalités d'un axe : un individu sous son parent, replié ou non.

export type IndividuTreeNode = {
  id: string
  nom: string
  parent: string | null
  children: ReadonlyArray<string>
}

export type IndividusTree = {
  roots: ReadonlyArray<string>
  nodes: ReadonlyMap<string, IndividuTreeNode>
}

// Au-delà, une fratrie donne trop de lignes et de lectures : on ne la déplie pas, et un
// référentiel racine de cette taille ne se met pas en lignes.
export const MAX_INDIVIDUS_PAR_FRATRIE = 200

const ROOT_KEY = ''

// Un individu rattaché à plusieurs parents se range sous le premier connu, comme dans le
// sélecteur d'individu. Les fratries sont dans l'ordre alphabétique.
export const buildIndividusTree = (
  individus: ReadonlyArray<{ id: string; nom: string; parents: ReadonlyArray<string> }>,
): IndividusTree => {
  const knownIds = new Set(individus.map((individu) => individu.id))
  const parentOf = (individu: { parents: ReadonlyArray<string> }): string | null =>
    individu.parents.find((parent) => knownIds.has(parent)) ?? null
  const sorted = individus.toSorted((left, right) => left.nom.localeCompare(right.nom, 'fr'))
  const idsByParent = groupBy(sorted, (individu) => parentOf(individu) ?? ROOT_KEY)
  const childrenOf = (id: string): string[] => (idsByParent[id] ?? []).map((child) => child.id)
  return {
    roots: childrenOf(ROOT_KEY),
    nodes: new Map(
      individus.map((individu) => [
        individu.id,
        {
          id: individu.id,
          nom: individu.nom,
          parent: parentOf(individu),
          children: childrenOf(individu.id),
        },
      ]),
    ),
  }
}

// L'arbre que montre le tableau : toute la hiérarchie, ou le seul individu choisi quand elle
// n'est pas encore chargée ou que ses racines sont trop nombreuses.
export const resolveIndividusTree = ({
  tree,
  individu,
}: {
  tree: IndividusTree
  individu: { id: string; nom: string }
}): IndividusTree => {
  const isComparable = tree.nodes.has(individu.id) && tree.roots.length <= MAX_INDIVIDUS_PAR_FRATRIE
  if (isComparable) return tree
  return {
    roots: [individu.id],
    nodes: new Map([[individu.id, { ...individu, parent: null, children: [] }]]),
  }
}

// L'individu et ses ancêtres : ce qu'il faut déplier pour le voir, lui et ses enfants.
export const listPathIds = ({ tree, id }: { tree: IndividusTree; id: string }): string[] => {
  const path: string[] = []
  let current = tree.nodes.get(id)
  while (current) {
    path.push(current.id)
    current = current.parent === null ? undefined : tree.nodes.get(current.parent)
  }
  return path
}

export type IndividuVisible = {
  id: string
  nom: string
  depth: number
  parent: string | null
  // Comme une modalité : la racine qui agrège tout, un individu qui en agrège d'autres, ou un
  // individu sans enfant.
  kind: ModaliteKind
  // `null` : rien à déplier (pas d'enfant, ou une fratrie trop nombreuse).
  isOpen: boolean | null
}

const kindOf = (node: IndividuTreeNode): ModaliteKind => {
  if (node.children.length === 0) return 'feuille'
  return node.parent === null ? 'tous' : 'parente'
}

// Ordre de lecture du tableau : chaque individu suivi de ses enfants quand il est déplié.
export const listVisibleIndividus = ({
  tree,
  isOpen,
}: {
  tree: IndividusTree
  isOpen: (id: string) => boolean
}): IndividuVisible[] => {
  const visit = ({ id, depth }: { id: string; depth: number }): IndividuVisible[] => {
    const node = tree.nodes.get(id)
    if (!node) return []
    const canOpen = node.children.length > 0 && node.children.length <= MAX_INDIVIDUS_PAR_FRATRIE
    const isNodeOpen = canOpen && isOpen(id)
    const children = isNodeOpen ? node.children : []
    return [
      {
        id,
        nom: node.nom,
        depth,
        parent: node.parent,
        kind: kindOf(node),
        isOpen: canOpen ? isNodeOpen : null,
      },
      ...children.flatMap((child) => visit({ id: child, depth: depth + 1 })),
    ]
  }
  return tree.roots.flatMap((id) => visit({ id, depth: 0 }))
}

// Les individus affichés, une fratrie par groupe : chaque fratrie se lit à part, pour que
// déplier un individu ne relise que ses enfants.
export const groupVisibleIdsByParent = (
  visibles: ReadonlyArray<{ id: string; parent: string | null }>,
): string[][] =>
  Object.values(groupBy(visibles, (visible) => visible.parent ?? ROOT_KEY)).map((fratrie) =>
    fratrie.map((visible) => visible.id),
  )
