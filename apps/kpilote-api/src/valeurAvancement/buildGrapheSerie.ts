import { type FonctionCalculAxe } from '@pilote/kpilote-shared/axe'
import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'

import {
  type ArbreModalites,
  type AxeCalcul,
  buildArbreModalites,
  descendOneLevel,
  isNiveauCalcule,
  type ModaliteCalcul,
  type Selection,
} from '@/axe/modalites'
import {
  findObservedCombinaison,
  type ObservedCombinaison,
  isObserved,
  groupObservedCombinaisons,
} from '@/axe/observationsIndividu'
import { getFonctionAgregationActive } from '@/indicateur/resolveAgregation'
import { celluleKey, type SaisiesCellule } from '@/valeurAvancement/cellule'
import {
  type AgregationNoeud,
  type GrapheSerie,
  type IndividuRef,
  type Noeud,
  type SaisieTronquee,
} from '@/valeurAvancement/resolveSerieNoeud'

// Construit le graphe de résolution consommé par `resolveSerieNoeud`, pour
// tout indicateur, avec ou sans axe. Fonctions pures ; règle et schémas dans
// la spec multifiltre, §5.
//
// Un nœud est un individu et une sélection : pour chaque axe, une modalité, ou
// la marginale si l'axe est absent de la sélection. Pour un nœud, on applique la
// première règle qui convient (`decideRule`) :
//
// 1. L'individu se calcule à partir de ses individus enfants (il en a, et la
//    fonction de son référentiel n'est pas NONE) : ses enfants sont la même
//    sélection pour chacun d'eux, combinés avec la fonction du référentiel. Les
//    axes se combinent donc avant la hiérarchie des individus (chemin 1,
//    PIL-1963).
//
//      PACA · Jeunes                 fonction du référentiel des régions
//      ├── 84 · Jeunes
//      └── 13 · Jeunes
//
// 2. Sinon, si un axe calculé (SUM, AVG) n'est pas sur une feuille, le nœud se
//    calcule à partir du niveau du dessous de cet axe. La marginale se calcule à
//    partir des classes d'âge, « Jeunes » à partir de ses tranches. On ne prend
//    que les modalités qui ont des saisies pour cet individu (cube creux), et on
//    les combine avec la fonction de l'axe.
//
//      84 · marginale                fonction de l'axe Âge
//      ├── 84 · Jeunes               fonction de l'axe Âge
//      │   ├── 84 · 16-17 ans        saisie
//      │   └── 84 · 18-25 ans        saisie
//      └── 84 · Adultes              fonction de l'axe Âge
//          └── 84 · 26-44 ans        saisie (45-64 ans, jamais saisi, est écarté)
//
//    Avec deux axes à calculer, on descend d'abord le dernier déclaré. Le calcul
//    combine donc en premier les modalités du premier axe déclaré, puis celles du
//    suivant. L'ordre change le résultat dès qu'il y a une moyenne et des cases
//    vides (point n°2, PIL-1963).
//
//      Opérateur déclaré en premier, Fraude en second (m. : marginale) :
//      84 · m. · m.                  Fraude, déclaré en dernier, se descend d'abord
//      ├── 84 · m. · TVA             puis Opérateur, combiné au plus près des saisies
//      │   ├── 84 · Orange · TVA     saisie
//      │   └── 84 · SFR · TVA        saisie
//      └── 84 · m. · IR
//          └── 84 · Orange · IR      saisie (SFR · IR, jamais saisi, est écarté)
//
// 3. Sinon, plus aucun axe n'est à calculer : on lit la valeur saisie sur le
//    nœud. Sur un axe sans calcul (NONE), on arrive ici à n'importe quel niveau,
//    marginale comprise. Sur un axe calculé (SUM, AVG), seulement sur une feuille :
//    ses autres niveaux passent par la règle 2. Une valeur peut se saisir à tout
//    niveau, mais celle d'un niveau qu'un axe calcule est gardée sans être lue.
//
//      84 · 16-17 ans                axe Âge en SUM : feuille, on lit sa saisie
//      84 · Jeunes                   axe Âge en SUM : règle 2, sa saisie n'est pas lue
//      84 · Jeunes                   axe Âge en NONE : on lit la saisie de « Jeunes »
//      84 · marginale                axe Âge en NONE : on lit la saisie de la marginale
//
// Sans axe, la règle 2 ne s'applique jamais : on retrouve le calcul historique
// sur la combinaison vide.

type Rule =
  | {
      type: 'agregationIndividus'
      fonction: FonctionAgregation
      enfants: ReadonlyArray<IndividuRef>
    }
  | { type: 'agregationAxe'; axe: AxeCalcule; selections: ReadonlyArray<Selection> }
  | { type: 'saisie' }

type AxeCalcule = AxeCalcul & { fonction: FonctionCalculAxe }

// Entrées de la construction, en lecture seule.
type Context = {
  axes: ReadonlyArray<AxeCalcul>
  arbre: ArbreModalites
  hierarchy: {
    enfantsByParent: ReadonlyMap<string, ReadonlyArray<IndividuRef>>
    fonctionAgregationByReferentiel: ReadonlyMap<string, FonctionAgregation>
    referentielByIndividu: ReadonlyMap<string, string>
  }
  observedByIndividu: ReadonlyMap<string, ReadonlyArray<ObservedCombinaison>>
  saisiesByCellule: ReadonlyMap<string, ReadonlyArray<SaisieTronquee>>
  resolvedIndividuIds: ReadonlySet<string>
}

// Le graphe en cours de construction, rempli au fil des nœuds.
type GrapheInProgress = {
  agregationByNoeud: Map<string, AgregationNoeud>
  saisiesByNoeud: Map<string, ReadonlyArray<SaisieTronquee>>
  built: Set<string>
}

export const buildGrapheSerie = ({
  individus,
  enfantsByParent,
  fonctionAgregationByReferentiel,
  axes,
  modalites,
  cellules,
  modalitesByCombinaison,
  resolvedIndividuIds = new Set(),
}: {
  individus: Iterable<IndividuRef>
  enfantsByParent: ReadonlyMap<string, ReadonlyArray<IndividuRef>>
  fonctionAgregationByReferentiel: ReadonlyMap<string, FonctionAgregation>
  // Dans l'ordre de déclaration ; vide pour un indicateur sans axe.
  axes: ReadonlyArray<AxeCalcul>
  modalites: ReadonlyArray<ModaliteCalcul>
  // Les saisies chargées, par cellule (individu × combinaison) : seulement celles
  // des combinaisons lues (`isCombinaisonLue`).
  cellules: ReadonlyArray<SaisiesCellule>
  // combinaisonId → (axeId → modaliteId) ; vide pour un indicateur sans axe.
  modalitesByCombinaison: ReadonlyMap<string, ReadonlyMap<string, string>>
  // Individus dont l'appelant a déjà la série et la met dans le cache du moteur : on ne
  // construit rien sous leurs nœuds.
  resolvedIndividuIds?: ReadonlySet<string>
}): {
  graphe: GrapheSerie
  noeud: (params: { individu: IndividuRef; selection?: Selection }) => Noeud
} => {
  // Une combinaison est observée pour un individu dès qu'elle porte une saisie.
  const cellulesSaisies = cellules.filter((cellule) => cellule.saisies.length > 0)
  const context: Context = {
    axes,
    arbre: buildArbreModalites(modalites),
    hierarchy: {
      enfantsByParent,
      fonctionAgregationByReferentiel,
      referentielByIndividu: new Map(
        [...individus].map((individu) => [individu.id, individu.referentielId]),
      ),
    },
    observedByIndividu: groupObservedCombinaisons({
      cellules: cellulesSaisies,
      modalitesByCombinaison,
    }),
    saisiesByCellule: new Map(
      cellulesSaisies.map((cellule) => [celluleKey(cellule), cellule.saisies]),
    ),
    resolvedIndividuIds,
  }
  const graphe: GrapheInProgress = {
    agregationByNoeud: new Map(),
    saisiesByNoeud: new Map(),
    built: new Set(),
  }
  return {
    // Mêmes Maps que la construction : elles se remplissent à chaque appel de `noeud`.
    graphe: {
      agregationByNoeud: graphe.agregationByNoeud,
      saisiesByNoeud: graphe.saisiesByNoeud,
    },
    // Construction à la demande, à partir des nœuds cibles.
    noeud: ({ individu, selection = new Map() }) =>
      buildNoeud({ context, graphe, individu, selection }),
  }
}

const buildNoeud = ({
  context,
  graphe,
  individu,
  selection,
}: {
  context: Context
  graphe: GrapheInProgress
  individu: IndividuRef
  selection: Selection
}): Noeud => {
  const noeud = noeudOf({ context, individu, selection })
  if (graphe.built.has(noeud.key)) return noeud
  graphe.built.add(noeud.key)

  // Série déjà dans le cache du moteur : le nœud garde sa nature (dérivé ou saisi, que lisent
  // les contributions de son parent), mais on ne construit rien dessous.
  const isResolved = context.resolvedIndividuIds.has(individu.id)
  const rule = decideRule({ context, individu, selection })
  switch (rule.type) {
    case 'agregationIndividus':
      graphe.agregationByNoeud.set(noeud.key, {
        fonction: rule.fonction,
        enfants: isResolved
          ? []
          : rule.enfants.map((enfant) =>
              buildNoeud({ context, graphe, individu: enfant, selection }),
            ),
      })
      break
    case 'agregationAxe':
      graphe.agregationByNoeud.set(noeud.key, {
        fonction: rule.axe.fonction,
        enfants: isResolved
          ? []
          : rule.selections.map((detail) =>
              buildNoeud({ context, graphe, individu, selection: detail }),
            ),
      })
      break
    case 'saisie': {
      const saisies = findSaisies({ context, individu, selection })
      if (saisies) graphe.saisiesByNoeud.set(noeud.key, saisies)
      break
    }
  }
  return noeud
}

const decideRule = ({
  context,
  individu,
  selection,
}: {
  context: Context
  individu: IndividuRef
  selection: Selection
}): Rule => {
  const fonction = getFonctionAgregationActive({
    individuId: individu.id,
    hierarchy: context.hierarchy,
  })
  if (fonction) {
    return {
      type: 'agregationIndividus',
      fonction,
      enfants: context.hierarchy.enfantsByParent.get(individu.id) ?? [],
    }
  }
  const axe = findAxeToExpand({ context, selection })
  if (axe) {
    const observed = context.observedByIndividu.get(individu.id) ?? []
    return {
      type: 'agregationAxe',
      axe,
      selections: descendOneLevel({ arbre: context.arbre, axe, selection }).filter((detail) =>
        isObserved({ axes: context.axes, arbre: context.arbre, observed, selection: detail }),
      ),
    }
  }
  return { type: 'saisie' }
}

const noeudOf = ({
  context: { axes, arbre },
  individu,
  selection,
}: {
  context: Context
  individu: IndividuRef
  selection: Selection
}): Noeud => ({
  key: [individu.id, ...axes.map((axe) => selection.get(axe.id) ?? '*')].join('~'),
  individuPublicId: individu.publicId,
  modalites: axes.flatMap((axe) => {
    const modaliteId = selection.get(axe.id)
    const modalite = modaliteId === undefined ? undefined : arbre.modaliteById.get(modaliteId)
    return modalite ? [modalite.publicId] : []
  }),
})

// Dernier axe calculé encore à détailler : sur la marginale ou une modalité parente.
// Un axe sans calcul ne se détaille jamais : chacun de ses niveaux se saisit.
const findAxeToExpand = ({
  context: { axes, arbre },
  selection,
}: {
  context: Context
  selection: Selection
}): AxeCalcule | undefined =>
  axes.findLast((axe): axe is AxeCalcule =>
    isNiveauCalcule({ axe, arbre, modaliteId: selection.get(axe.id) }),
  )

// Saisies d'un nœud saisi : celles de la combinaison observée qui correspond
// exactement à sa sélection (sans axe, la combinaison vide).
const findSaisies = ({
  context: { axes, observedByIndividu, saisiesByCellule },
  individu,
  selection,
}: {
  context: Context
  individu: IndividuRef
  selection: Selection
}): ReadonlyArray<SaisieTronquee> | undefined => {
  const observed = findObservedCombinaison({
    axes,
    observed: observedByIndividu.get(individu.id) ?? [],
    selection,
  })
  return observed
    ? saisiesByCellule.get(
        celluleKey({ individuId: individu.id, combinaisonId: observed.combinaisonId }),
      )
    : undefined
}
