import { depthFirst } from '@pilote/kpilote-shared/modaliteTree'
import { type CombinaisonIds } from '@pilote/kpilote-shared/valeursCombinaison'
import { sortBy } from 'es-toolkit'
import { Sigma } from 'lucide-react'

import { type TableauValeursContext } from '@/lib/axes/tableauValeurs'
import { formatIsoDateFr, formatNumberFrFull } from '@/lib/format'
import {
  type CelluleGrille,
  type CelluleMarker,
  type ColonneGrille,
  type LigneGrille,
} from '@/lib/grilleValeurs'

// La cellule du tableau croisé qu'une ligne représente : sa combinaison et sa date.
export type LigneTarget = { ids: CombinaisonIds; periode: string }

export type LignesValeurs = {
  colonnes: ColonneGrille[]
  lignes: LigneGrille[]
  // `targets[ligne.index]` : la cellule de la ligne, pour l'expliquer dans la barre de formule.
  targets: LigneTarget[]
}

// Une valeur calculée (agrégat) se distingue d'une saisie par son pictogramme, pas par sa
// seule couleur.
const MARKER_CALCULEE: CelluleMarker = { icon: Sigma, label: 'Valeur calculée' }

// La vue en lignes est en lecture seule.
const READ_ONLY_CELLULE = {
  tone: 'DEFAULT',
  marker: null,
  alignRight: false,
  isEditable: false,
} as const

const toCelluleEntite = ({ id, nom }: { id: string; nom: string }): CelluleGrille => ({
  ...READ_ONLY_CELLULE,
  text: nom,
  identifiant: id,
})

// Le cube d'un individu décomposé en lignes, au format de l'import : une ligne par combinaison
// de modalités feuilles et par date où l'API a un point, dans l'ordre des axes.
export const buildLignesValeurs = ({
  context,
  individu,
}: {
  context: TableauValeursContext
  individu: { id: string; nom: string }
}): LignesValeurs => {
  const { axes, series } = context
  const rankByFeuilleByAxe = axes.map(
    (axe) =>
      new Map(
        depthFirst({ tree: axe.tree })
          .filter((node) => node.kind === 'feuille')
          .map((node, rank) => [node.id, rank] as const),
      ),
  )
  const points = [...series.values()].flatMap(({ ids, valeurs }) => {
    const ranks = ids.map((id, index) => rankByFeuilleByAxe[index]?.get(id))
    if (ranks.some((rank) => rank === undefined)) return []
    return valeurs.map((point) => ({ ids, ranks, point }))
  })
  const ordered = sortBy(points, [
    ...axes.map((_, index) => (item: (typeof points)[number]) => item.ranks[index] ?? 0),
    (item) => item.point.date,
  ])

  const colonnes: ColonneGrille[] = [
    { type: 'INDIVIDU', label: 'Individu' },
    ...axes.map((axe, rang): ColonneGrille => ({ type: 'AXE', label: axe.nom, axe: axe.id, rang })),
    { type: 'DATE', label: 'Date' },
    { type: 'VALEUR', label: 'Valeur' },
  ]
  const lignes = ordered.map(({ ids, point }, index): LigneGrille => {
    const isCalculee = point.type === 'derivee'
    return {
      index,
      numero: index + 1,
      cellules: [
        toCelluleEntite(individu),
        ...ids.map((id, rang) => toCelluleEntite({ id, nom: axes[rang]?.tree.get(id)?.nom ?? id })),
        { ...READ_ONLY_CELLULE, text: formatIsoDateFr(point.date), identifiant: null },
        {
          ...READ_ONLY_CELLULE,
          text: formatNumberFrFull(point.valeur),
          identifiant: null,
          alignRight: true,
          tone: isCalculee ? 'MUTED' : 'DEFAULT',
          marker: isCalculee ? MARKER_CALCULEE : null,
        },
      ],
    }
  })
  return {
    colonnes,
    lignes,
    targets: ordered.map(({ ids, point }) => ({ ids, periode: point.date })),
  }
}
