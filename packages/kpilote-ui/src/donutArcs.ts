import { partition, sumBy } from 'es-toolkit'

export type DonutSegment = { key: string; value: number; className: string }
export type DonutArc = DonutSegment & { length: number; start: number }

// Longueur minimale d'une part non vide, en unités de périmètre : au prorata, une
// part de 1 sur 500 disparaîtrait derrière l'espace entre segments, et sa mise en
// avant ne se verrait pas.
export const MIN_ARC_LENGTH = 4

// Longueur de chaque segment : au prorata, les petites parts portées au minimum, le
// reste du périmètre partagé entre les autres.
const lengthsOf = ({
  segments,
  circumference,
  total,
}: {
  segments: ReadonlyArray<DonutSegment>
  circumference: number
  total: number
}): ReadonlyArray<number> => {
  const isSmall = (segment: DonutSegment) =>
    segment.value > 0 && (segment.value / total) * circumference < MIN_ARC_LENGTH
  const [small, others] = partition(segments, isSmall)
  const remaining = circumference - small.length * MIN_ARC_LENGTH
  const othersTotal = sumBy(others, (segment) => segment.value)
  return segments.map((segment) => {
    if (isSmall(segment)) return MIN_ARC_LENGTH
    return othersTotal === 0 ? 0 : (segment.value / othersTotal) * remaining
  })
}

// Longueur et départ de chaque segment sur le périmètre, dans l'ordre donné.
export const buildDonutArcs = ({
  segments,
  circumference,
}: {
  segments: ReadonlyArray<DonutSegment>
  circumference: number
}): ReadonlyArray<DonutArc> => {
  const total = sumBy(segments, (segment) => segment.value)
  if (total === 0) return []
  const lengths = lengthsOf({ segments, circumference, total })
  return segments.map((segment, index) => ({
    ...segment,
    length: lengths[index] ?? 0,
    start: sumBy(lengths.slice(0, index), (length) => length),
  }))
}
