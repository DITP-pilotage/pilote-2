import { roundToSignificantDigits } from '@pilote/kpilote-shared/nombre'
import { maxBy, uniq } from 'es-toolkit'

import { formatNumberFr } from '@/lib/format'

/**
 * Une classe de la légende : valeurs dans [gte, lt[, une borne absente est ouverte.
 * Avec `value`, la classe ne retient que cette valeur exacte (une catégorie).
 */
export type CarteClasse = {
  gte?: number
  lt?: number
  value?: number
  label: string
  color: string
}

export const NOMBRE_CLASSES_CARTE = 5

// Du plus clair au plus foncé, une teinte par classe quand il y en a cinq.
const COULEUR_LA_PLUS_FONCEE = '#3730a3'
const PALETTE_CLASSES = ['#e0e7ff', '#b4b6ea', '#8987d4', '#5f5abd', COULEUR_LA_PLUS_FONCEE]

// Quantile par interpolation linéaire sur des valeurs triées.
const quantileOf = ({
  sorted,
  ratio,
}: {
  sorted: ReadonlyArray<number>
  ratio: number
}): number => {
  const position = ratio * (sorted.length - 1)
  const lower = sorted[Math.floor(position)] ?? 0
  const upper = sorted[Math.ceil(position)] ?? lower
  return lower + (upper - lower) * (position - Math.floor(position))
}

const colorOf = ({ index, count }: { index: number; count: number }): string => {
  const last = PALETTE_CLASSES.length - 1
  const paletteIndex = count === 1 ? last : Math.round((index * last) / (count - 1))
  return PALETTE_CLASSES[paletteIndex] ?? COULEUR_LA_PLUS_FONCEE
}

// Du plus lisible au plus précis : on garde le premier arrondi qui ne fusionne pas de bornes.
const CHIFFRES_SIGNIFICATIFS = [1, 2, 3] as const

// Bornes aux quantiles, arrondies pour se lire d'un coup d'œil (« 500–2 000 »). Une
// borne qui laisserait une classe vide est écartée.
const buildBornesArrondies = ({
  sorted,
  digits,
}: {
  sorted: ReadonlyArray<number>
  digits: number
}): ReadonlyArray<number> => {
  const min = sorted[0] ?? 0
  const max = sorted.at(-1) ?? 0
  const bornes = Array.from({ length: NOMBRE_CLASSES_CARTE - 1 }, (_, index) =>
    roundToSignificantDigits({
      value: quantileOf({ sorted, ratio: (index + 1) / NOMBRE_CLASSES_CARTE }),
      digits,
    }),
  )
  return uniq(bornes).filter((borne) => borne > min && borne <= max)
}

// Des valeurs serrées (50 à 84 %) fusionnent à un chiffre significatif : on monte en
// précision jusqu'à retrouver toutes les bornes. Des valeurs presque toutes égales
// donnent quand même moins de cinq classes.
const buildBornes = (sorted: ReadonlyArray<number>): ReadonlyArray<number> => {
  const candidates = CHIFFRES_SIGNIFICATIFS.map((digits) =>
    buildBornesArrondies({ sorted, digits }),
  )
  const complete = candidates.find((bornes) => bornes.length === NOMBRE_CLASSES_CARTE - 1)
  return complete ?? maxBy(candidates, (bornes) => bornes.length) ?? []
}

export const buildCarteClasses = (valeurs: ReadonlyArray<number>): ReadonlyArray<CarteClasse> => {
  const sorted = valeurs.toSorted((a, b) => a - b)
  const min = sorted[0]
  if (min === undefined) return []

  const bornes = buildBornes(sorted)
  const first = bornes[0]
  const last = bornes.at(-1)
  if (first === undefined || last === undefined) {
    return [{ gte: min, label: formatNumberFr(min), color: colorOf({ index: 0, count: 1 }) }]
  }

  const count = bornes.length + 1
  const middles = bornes.slice(1).map((borne, index) => {
    const previous = bornes[index] ?? first
    return {
      gte: previous,
      lt: borne,
      label: `${formatNumberFr(previous)}–${formatNumberFr(borne)}`,
    }
  })
  return [
    { lt: first, label: `< ${formatNumberFr(first)}` },
    ...middles,
    { gte: last, label: `≥ ${formatNumberFr(last)}` },
  ].map((classe, index) => ({ ...classe, color: colorOf({ index, count }) }))
}
