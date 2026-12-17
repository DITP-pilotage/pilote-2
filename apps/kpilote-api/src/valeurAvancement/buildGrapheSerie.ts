import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'

import {
  buildCube,
  type Combinaison,
  type Cube,
  detailPosition,
  findCombinaison,
  findLastPositionCalculee,
} from '@/axe/cube'
import { type AxeCalcul, type ModaliteCalcul, type Selection } from '@/axe/modalites'
import { getFonctionAgregationActive } from '@/indicateur/resolveAgregation'
import { type SaisiesCellule } from '@/valeurAvancement/cellule'
import {
  type CelluleCalcul,
  indexSaisies,
  type SaisiesIndex,
} from '@/valeurAvancement/indexSaisies'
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
  | { type: 'agregationIndividus'; fonction: FonctionAgregation; enfants: CelluleCalcul[] }
  | { type: 'agregationAxe'; fonction: FonctionAgregation; enfants: CelluleCalcul[] }
  | { type: 'saisie' }

// Entrées de la construction, en lecture seule.
type Context = {
  cube: Cube
  saisies: SaisiesIndex
  hierarchy: {
    enfantsByParent: ReadonlyMap<string, ReadonlyArray<IndividuRef>>
    fonctionAgregationByReferentiel: ReadonlyMap<string, FonctionAgregation>
    referentielByIndividu: ReadonlyMap<string, string>
  }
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
  // Les saisies chargées, par cellule (individu × combinaison).
  cellules: ReadonlyArray<SaisiesCellule>
  // combinaisonId → (axeId → modaliteId) ; vide pour un indicateur sans axe.
  modalitesByCombinaison: ReadonlyMap<string, Selection>
  // Individus dont l'appelant a déjà la série et la met dans le cache du moteur : on ne
  // construit rien sous leurs nœuds.
  resolvedIndividuIds?: ReadonlySet<string>
}): {
  graphe: GrapheSerie
  noeud: (params: { individu: IndividuRef; selection?: Selection }) => Noeud
} => {
  const cube = buildCube({ axes, modalites })
  const context: Context = {
    cube,
    saisies: indexSaisies({ cube, cellules, modalitesByCombinaison }),
    hierarchy: {
      enfantsByParent,
      fonctionAgregationByReferentiel,
      referentielByIndividu: new Map(
        [...individus].map((individu) => [individu.id, individu.referentielId]),
      ),
    },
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
      buildNoeud({
        context,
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

const buildNoeud = ({
  context,
  graphe,
  cellule,
}: {
  context: Context
  graphe: GrapheInProgress
  cellule: CelluleCalcul
}): Noeud => {
  const noeud = toNoeud(cellule)
  if (graphe.built.has(noeud.key)) return noeud
  graphe.built.add(noeud.key)

  const rule = decideRule({ context, cellule })
  if (rule.type === 'saisie') {
    const saisies = context.saisies.saisiesOf(cellule)
    if (saisies) graphe.saisiesByNoeud.set(noeud.key, saisies)
    return noeud
  }
  // Série déjà dans le cache du moteur : le nœud garde sa nature (dérivé ou saisi, que lisent
  // les contributions de son parent), mais on ne construit rien dessous.
  const isResolved = context.resolvedIndividuIds.has(cellule.individu.id)
  const enfants = isResolved ? [] : rule.enfants
  graphe.agregationByNoeud.set(noeud.key, {
    fonction: rule.fonction,
    enfants: enfants.map((enfant) => buildNoeud({ context, graphe, cellule: enfant })),
  })
  return noeud
}

const decideRule = ({
  context: { hierarchy, saisies },
  cellule: { individu, combinaison },
}: {
  context: Context
  cellule: CelluleCalcul
}): Rule => {
  const fonction = getFonctionAgregationActive({ individuId: individu.id, hierarchy })
  if (fonction) {
    const individusEnfants = hierarchy.enfantsByParent.get(individu.id) ?? []
    return {
      type: 'agregationIndividus',
      fonction,
      enfants: individusEnfants.map((enfant) => ({ individu: enfant, combinaison })),
    }
  }
  const position = findLastPositionCalculee(combinaison)
  if (position) {
    return {
      type: 'agregationAxe',
      fonction: position.axe.fonction,
      enfants: detailPosition({ combinaison, position })
        .map((detail) => ({ individu, combinaison: detail }))
        .filter(saisies.isObserved),
    }
  }
  return { type: 'saisie' }
}

const toNoeud = ({ individu, combinaison }: CelluleCalcul): Noeud => ({
  key: `${individu.id}~${combinaison.key}`,
  individuPublicId: individu.publicId,
  modalites: combinaison.positions.flatMap(({ modalite }) => (modalite ? [modalite.publicId] : [])),
})
