import { type PointInterne } from '@/valeurAvancement/resolveSerieNoeud'

// Les points d'une série qu'une lecture demande : tous, les N derniers, ou le
// premier. Seuls ceux-là sont chargés et gardés.
export type SerieWindow = { type: 'ALL' } | { type: 'LAST'; count: number } | { type: 'FIRST' }

// Avec des saisies limitées, seuls les points demandés d'une série sont justes :
// on ne garde que ceux-là, et c'est cette série que le moteur relit pour calculer
// un parent.
export const keepWindowPoints = ({
  serie,
  window,
}: {
  serie: ReadonlyArray<PointInterne>
  window: SerieWindow
}): ReadonlyArray<PointInterne> => {
  if (window.type === 'FIRST') return serie.slice(0, 1)
  if (window.type === 'LAST') return keepLastPoints({ serie, lastPointCount: window.count })
  return serie
}

// Avec des saisies limitées aux N dernières par cellule, seuls les N derniers
// points d'une série sont justes : on ne rend que ceux-là.
export const keepLastPoints = ({
  serie,
  lastPointCount,
}: {
  serie: ReadonlyArray<PointInterne>
  lastPointCount: number | null
}): ReadonlyArray<PointInterne> =>
  lastPointCount === null ? serie : serie.slice(Math.max(serie.length - lastPointCount, 0))
