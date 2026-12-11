import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'
import { TOUS_ID } from '@pilote/kpilote-shared/modaliteTree'
import {
  type CombinaisonIds,
  type ExplicationCellule,
  type TermeExplication,
} from '@pilote/kpilote-shared/valeursCombinaison'
import { keyBy, partition, sumBy } from 'es-toolkit'

import { type AxeTableau, serieKey } from '@/lib/axes/tableauValeurs'

export type DisplayedTerme = {
  key: string
  nom: string
  valeur: number | null
  // Part du total, seulement pour une somme de termes positifs : une moyenne n'a pas de part,
  // et un terme négatif donnerait des parts hors de 0 à 100 %.
  part: number | null
}

// Les termes d'un agrégat, du plus grand au plus petit ; ceux sans valeur à la fin.
export const orderTermes = ({
  termes,
  fonction,
  nomOf,
}: {
  termes: ReadonlyArray<TermeExplication>
  fonction: FonctionAgregation
  nomOf: (terme: TermeExplication) => string
}): DisplayedTerme[] => {
  const [withValeur, withoutValeur] = partition(termes, (terme) => terme.valeur !== null)
  const total = sumBy(withValeur, (terme) => terme.valeur ?? 0)
  const hasNegativeTerme = withValeur.some((terme) => (terme.valeur ?? 0) < 0)
  const hasPart = fonction === 'SUM' && total > 0 && !hasNegativeTerme
  const toDisplayedTerme = (terme: TermeExplication): DisplayedTerme => ({
    key: serieKey(terme),
    nom: nomOf(terme),
    valeur: terme.valeur,
    part: hasPart && terme.valeur !== null ? terme.valeur / total : null,
  })
  return [
    ...withValeur.toSorted((first, second) => (second.valeur ?? 0) - (first.valeur ?? 0)),
    ...withoutValeur,
  ].map(toDisplayedTerme)
}

// `key` : deux axes peuvent porter le même nom, pas le même identifiant.
export type ReferenceLine = { key: string; label: string; value: string }

// La référence d'une cellule : son individu, puis un axe par ligne (« Opérateur : Orange »).
export const referenceLinesOf = ({
  axes,
  ids,
  individuNom,
}: {
  axes: ReadonlyArray<AxeTableau>
  ids: CombinaisonIds
  individuNom: string
}): ReferenceLine[] => [
  { key: 'individu', label: 'Individu', value: individuNom },
  ...ids.map((id, index) => {
    const axe = axes[index]
    const nom = id === TOUS_ID ? 'Tous' : (axe?.tree.get(id)?.nom ?? id)
    return { key: `axe-${axe?.id ?? index}`, label: axe?.nom ?? '', value: nom }
  }),
]

// Les cellules qui alimentent la cellule expliquée, par `serieKey` : les modalités enfants
// d'un agrégat d'axe, les individus enfants d'un agrégat d'individus.
export const listPrecedentKeys = (explication: ExplicationCellule | null): Set<string> => {
  if (explication?.kind !== 'axe' && explication?.kind !== 'individus') return new Set()
  return new Set(explication.termes.map((terme) => serieKey(terme)))
}

// Les contributions ne portent que l'identifiant des individus ; sans le référentiel chargé, on
// affiche l'identifiant.
export const buildNomOfIndividu = (
  individus: ReadonlyArray<{ id: string; nom: string }> | undefined,
): ((individuId: string) => string) => {
  const individuById = keyBy(individus ?? [], (individu) => individu.id)
  return (individuId) => individuById[individuId]?.nom ?? individuId
}
