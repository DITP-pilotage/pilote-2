import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'

import {
  type Combinaison,
  type Cube,
  detailPosition,
  findCombinaison,
  findLastPositionCalculee,
} from '@/axe/cube'
import { type Selection } from '@/axe/modalites'
import {
  getFonctionAgregation,
  type IndividuHierarchy,
  listEnfants,
} from '@/indicateur/individuHierarchy'
import { type IndividuRef } from '@/individu/individuRef'
import { type SaisiesCellule } from '@/valeurAvancement/cellule'
import {
  type CelluleCalcul,
  indexSaisies,
  type SaisiesIndex,
} from '@/valeurAvancement/indexSaisies'
import {
  type AgregationCellule,
  type CelluleRef,
  type GrapheCalcul,
  type SaisieTronquee,
} from '@/valeurAvancement/serieCellule'

// Construit le graphe de résolution consommé par `computeSerieCellule`, pour tout
// indicateur, avec ou sans axe. Fonctions pures ; la règle est dans la spec
// multifiltre, §5.
//
// Pour chaque cellule (un individu et une combinaison), trois questions dans l'ordre
// (`sourceOf`) : se calcule-t-elle à partir des individus enfants, sinon à partir d'un
// axe, sinon c'est une saisie. Les axes se combinent donc avant la hiérarchie des
// individus (chemin 1, PIL-1963). Sans axe, la deuxième question ne se pose jamais : on
// retrouve le calcul historique sur la combinaison vide.

// D'où vient la série d'une cellule.
type Source = Agregation | { type: 'saisie'; saisies: ReadonlyArray<SaisieTronquee> | undefined }

type Agregation = {
  type: 'agregation'
  fonction: FonctionAgregation
  enfants: ReadonlyArray<CelluleCalcul>
}

// Le graphe en cours de construction, rempli au fil des cellules.
type GrapheInProgress = {
  agregationByCellule: Map<string, AgregationCellule>
  saisiesByCellule: Map<string, ReadonlyArray<SaisieTronquee>>
  built: Set<string>
  // Individus sous lesquels on ne construit rien : leur série est déjà connue.
  resolvedIndividuIds: ReadonlySet<string>
}

export const buildGrapheCalcul = ({
  hierarchy,
  cube,
  cellules,
  modalitesByCombinaison,
  resolvedIndividuIds = new Set(),
}: {
  hierarchy: IndividuHierarchy
  cube: Cube
  // Les saisies chargées, par cellule (individu × combinaison).
  cellules: ReadonlyArray<SaisiesCellule>
  // combinaisonId → (axeId → modaliteId) ; vide pour un indicateur sans axe.
  modalitesByCombinaison: ReadonlyMap<string, Selection>
  // Individus dont l'appelant a déjà la série et la met dans le cache du moteur : on ne
  // construit rien sous leurs cellules.
  resolvedIndividuIds?: ReadonlySet<string>
}): {
  graphe: GrapheCalcul
  cellule: (params: { individu: IndividuRef; selection?: Selection }) => CelluleRef
} => {
  const saisies = indexSaisies({ cube, cellules, modalitesByCombinaison })
  const graphe: GrapheInProgress = {
    agregationByCellule: new Map(),
    saisiesByCellule: new Map(),
    built: new Set(),
    resolvedIndividuIds,
  }
  return {
    // Mêmes Maps que la construction : elles se remplissent à chaque appel de `cellule`.
    graphe: {
      agregationByCellule: graphe.agregationByCellule,
      saisiesByCellule: graphe.saisiesByCellule,
    },
    // Construction à la demande, à partir des cellules cibles.
    cellule: ({ individu, selection = new Map() }) =>
      buildCelluleRef({
        hierarchy,
        saisies,
        graphe,
        cellule: { individu, combinaison: combinaisonOf({ cube, selection }) },
      }),
  }
}

const combinaisonOf = (params: { cube: Cube; selection: Selection }): Combinaison => {
  const combinaison = findCombinaison(params)
  if (!combinaison) throw new Error('Sélection hors du cube : modalité inconnue de l’indicateur.')
  return combinaison
}

const buildCelluleRef = ({
  hierarchy,
  saisies,
  graphe,
  cellule,
}: {
  hierarchy: IndividuHierarchy
  saisies: SaisiesIndex
  graphe: GrapheInProgress
  cellule: CelluleCalcul
}): CelluleRef => {
  const celluleRef = toCelluleRef(cellule)
  if (graphe.built.has(celluleRef.key)) return celluleRef
  graphe.built.add(celluleRef.key)

  const source = sourceOf({ hierarchy, saisies, cellule })
  if (source.type === 'saisie') {
    if (source.saisies) graphe.saisiesByCellule.set(celluleRef.key, source.saisies)
    return celluleRef
  }
  // Série déjà dans le cache du moteur : la cellule reste agrégée, mais on ne construit rien
  // dessous.
  const isResolved = graphe.resolvedIndividuIds.has(cellule.individu.id)
  const enfants = isResolved ? [] : source.enfants
  graphe.agregationByCellule.set(celluleRef.key, {
    fonction: source.fonction,
    enfants: enfants.map((enfant) =>
      buildCelluleRef({ hierarchy, saisies, graphe, cellule: enfant }),
    ),
  })
  return celluleRef
}

// Question 3, quand les deux premières répondent non : la cellule est une saisie. Sur un
// axe sans calcul (NONE), c'est vrai à tout niveau, marginale comprise ; sur un axe calculé
// (SUM, AVG), seulement sur une feuille.
//
//   84 · 16-17 ans                axe Âge en SUM : feuille, on lit sa saisie
//   84 · Jeunes                   axe Âge en SUM : calculé, sa saisie n'est pas lue
//   84 · Jeunes                   axe Âge en NONE : on lit la saisie de « Jeunes »
//   84 · marginale                axe Âge en NONE : on lit la saisie de la marginale
const sourceOf = ({
  hierarchy,
  saisies,
  cellule,
}: {
  hierarchy: IndividuHierarchy
  saisies: SaisiesIndex
  cellule: CelluleCalcul
}): Source => {
  const agregation =
    findAgregationIndividus({ hierarchy, cellule }) ?? findAgregationAxe({ saisies, cellule })
  if (agregation) return agregation
  return { type: 'saisie', saisies: saisies.saisiesOf(cellule) }
}

// Question 1 : l'individu se calcule-t-il à partir de ses individus enfants ? Oui s'il en a
// et que la fonction de son référentiel n'est pas NONE. On lit la même combinaison chez
// chacun d'eux.
//
//   PACA · Jeunes                 fonction du référentiel des régions
//   ├── 84 · Jeunes
//   └── 13 · Jeunes
const findAgregationIndividus = ({
  hierarchy,
  cellule: { individu, combinaison },
}: {
  hierarchy: IndividuHierarchy
  cellule: CelluleCalcul
}): Agregation | null => {
  const fonction = getFonctionAgregation({ hierarchy, individu })
  if (!fonction) return null
  const enfants = listEnfants({ hierarchy, individu })
  return {
    type: 'agregation',
    fonction,
    enfants: enfants.map((enfant) => ({ individu: enfant, combinaison })),
  }
}

// Question 2 : un axe calculé (SUM, AVG) est-il sur sa marginale ou sur une modalité
// parente ? On le descend d'un niveau, en ne gardant que les cellules observées pour cet
// individu (cube creux).
//
//   84 · marginale                fonction de l'axe Âge
//   ├── 84 · Jeunes               fonction de l'axe Âge
//   │   ├── 84 · 16-17 ans        saisie
//   │   └── 84 · 18-25 ans        saisie
//   └── 84 · Adultes              fonction de l'axe Âge
//       └── 84 · 26-44 ans        saisie (45-64 ans, jamais saisi, est écarté)
//
// Avec deux axes à calculer, on descend d'abord le dernier déclaré. Le calcul combine donc
// en premier les modalités du premier axe déclaré, puis celles du suivant. L'ordre change
// le résultat dès qu'il y a une moyenne et des cases vides (point n°2, PIL-1963).
//
//   Opérateur déclaré en premier, Fraude en second (m. : marginale) :
//   84 · m. · m.                  Fraude, déclaré en dernier, se descend d'abord
//   ├── 84 · m. · TVA             puis Opérateur, combiné au plus près des saisies
//   │   ├── 84 · Orange · TVA     saisie
//   │   └── 84 · SFR · TVA        saisie
//   └── 84 · m. · IR
//       └── 84 · Orange · IR      saisie (SFR · IR, jamais saisi, est écarté)
const findAgregationAxe = ({
  saisies,
  cellule: { individu, combinaison },
}: {
  saisies: SaisiesIndex
  cellule: CelluleCalcul
}): Agregation | null => {
  const position = findLastPositionCalculee(combinaison)
  if (!position) return null
  const details = detailPosition({ combinaison, position })
  return {
    type: 'agregation',
    fonction: position.axe.fonction,
    enfants: details
      .map((detail) => ({ individu, combinaison: detail }))
      .filter(saisies.isObserved),
  }
}

const toCelluleRef = ({ individu, combinaison }: CelluleCalcul): CelluleRef => ({
  key: `${individu.id}~${combinaison.key}`,
  individuPublicId: individu.publicId,
  modalites: combinaison.positions.flatMap(({ modalite }) => (modalite ? [modalite.publicId] : [])),
})
