import { type FonctionCalculAxe, isFonctionCalculAxe } from '@pilote/kpilote-shared/axe'
import { cartesianProduct, groupBy, isNotNil, zip } from 'es-toolkit'

import { type AxeCalcul, type ModaliteCalcul, type Selection } from '@/axe/modalites'

// Le cube d'un indicateur : sur chaque axe, des positions rangées en arbre, et des
// combinaisons qui prennent une position par axe. Fonctions pures, sans individu ni
// valeur.
//
//   axe Âge        marginale            « Tous » à l'écran
//                  ├── Jeunes
//                  │   ├── 16-17 ans
//                  │   └── 18-25 ans
//                  └── Adultes

// Une position sur un axe : une modalité, ou la marginale, racine de l'arbre.
export type Position = {
  axe: AxeCalcul
  // null : la marginale.
  modalite: ModaliteCalcul | null
  enfants: ReadonlyArray<Position>
  // Les positions qu'une saisie faite ici alimente :
  // - axe calculé (SUM, AVG) : elle-même et tous les niveaux au-dessus, qui se
  //   calculent à partir d'elle ;
  // - axe sans calcul (NONE) : elle seule, chaque niveau se lit tel qu'il est saisi.
  //
  //   saisie        axe Âge en SUM                   axe Âge en NONE
  //   16-17 ans     16-17 ans, Jeunes, marginale     16-17 ans
  //   marginale     saisie jamais lue                marginale
  feeds: ReadonlyArray<Position>
}

// Une position par axe déclaré, dans l'ordre de déclaration ; aucune pour un indicateur
// sans axe. Ce qu'on saisit et ce qu'on lit se décrivent de la même façon : une saisie
// peut porter sur tout niveau (PIL-2152).
export type Combinaison = {
  // L'identifie parmi les combinaisons du même indicateur.
  key: string
  positions: ReadonlyArray<Position>
}

export type Cube = {
  // La marginale de chaque axe, dans l'ordre de déclaration.
  marginales: ReadonlyArray<Position>
  positionByModalite: ReadonlyMap<string, Position>
}

type PositionCalculee = Position & { axe: { fonction: FonctionCalculAxe } }

const NO_PARENT = ''

export const buildCube = ({
  axes,
  modalites,
}: {
  // Dans l'ordre de déclaration ; vide pour un indicateur sans axe.
  axes: ReadonlyArray<AxeCalcul>
  modalites: ReadonlyArray<ModaliteCalcul>
}): Cube => {
  const enfantsByParent = groupBy(modalites, (modalite) => modalite.parentId ?? NO_PARENT)
  const racinesByAxe = groupBy(enfantsByParent[NO_PARENT] ?? [], (modalite) => modalite.axeId)
  const positionByModalite = new Map<string, Position>()

  const buildPosition = ({
    axe,
    modalite,
    parentFeeds,
  }: {
    axe: AxeCalcul
    modalite: ModaliteCalcul | null
    parentFeeds: ReadonlyArray<Position>
  }): Position => {
    const enfants: Position[] = []
    const feeds: Position[] = []
    const position: Position = { axe, modalite, enfants, feeds }
    feeds.push(position)
    if (isFonctionCalculAxe(axe.fonction)) feeds.push(...parentFeeds)

    const modalitesEnfants = modalite ? enfantsByParent[modalite.id] : racinesByAxe[axe.id]
    for (const enfant of modalitesEnfants ?? []) {
      enfants.push(buildPosition({ axe, modalite: enfant, parentFeeds: feeds }))
    }
    if (modalite) positionByModalite.set(modalite.id, position)
    return position
  }

  return {
    marginales: axes.map((axe) => buildPosition({ axe, modalite: null, parentFeeds: [] })),
    positionByModalite,
  }
}

// La position se calcule à partir de ses enfants : sur un axe en SUM ou AVG, la marginale
// et les modalités parentes. Un axe sans calcul (NONE) ne calcule aucune position.
const isCalculee = (position: Position): position is PositionCalculee => {
  if (!isFonctionCalculAxe(position.axe.fonction)) return false
  const isMarginale = position.modalite === null
  return isMarginale || position.enfants.length > 0
}

const MARGINALE_KEY = '*'

const toCombinaison = (positions: ReadonlyArray<Position>): Combinaison => ({
  key: positions.map((position) => position.modalite?.id ?? MARGINALE_KEY).join('~'),
  positions,
})

// La combinaison d'une sélection. `undefined` si une modalité n'est pas dans le cube :
// créée ou supprimée pendant la lecture.
export const findCombinaison = ({
  cube,
  selection,
}: {
  cube: Cube
  selection: Selection
}): Combinaison | undefined => {
  const positions = cube.marginales.map((marginale) => {
    const modaliteId = selection.get(marginale.axe.id)
    return modaliteId === undefined ? marginale : cube.positionByModalite.get(modaliteId)
  })
  return positions.every(isNotNil) ? toCombinaison(positions) : undefined
}

// Une saisie n'est lue que si aucun axe ne calcule sa combinaison. Sur un niveau
// calculé, elle est gardée mais ignorée, comme celle d'un individu agrégé.
export const isCombinaisonLue = (combinaison: Combinaison): boolean =>
  !combinaison.positions.some(isCalculee)

// La saisie alimente la combinaison : sur chaque axe, sa position alimente celle de la
// combinaison.
export const isFedBy = ({
  combinaison,
  saisie,
}: {
  combinaison: Combinaison
  saisie: Combinaison
}): boolean =>
  zip(combinaison.positions, saisie.positions).every(([position, positionSaisie]) =>
    positionSaisie.feeds.includes(position),
  )

// Toutes les combinaisons que la saisie alimente : celles pour lesquelles `isFedBy` est vrai.
export const listCombinaisonsFedBy = (saisie: Combinaison): Combinaison[] =>
  cartesianProduct(...saisie.positions.map((position) => position.feeds)).map(toCombinaison)

// La position du dernier axe déclaré qui reste à calculer.
export const findLastPositionCalculee = (combinaison: Combinaison): PositionCalculee | undefined =>
  combinaison.positions.findLast(isCalculee)

// Descend un axe d'un niveau : une combinaison par enfant de la position.
export const detailPosition = ({
  combinaison,
  position,
}: {
  combinaison: Combinaison
  position: Position
}): Combinaison[] =>
  position.enfants.map((enfant) =>
    toCombinaison(
      combinaison.positions.map((current) => (current === position ? enfant : current)),
    ),
  )
