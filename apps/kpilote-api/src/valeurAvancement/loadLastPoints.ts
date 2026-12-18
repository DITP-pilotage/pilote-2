import { type DateTrunc } from '@pilote/kpilote-shared/dates'

import { type IndividuRef } from '@/individu/individuRef'
import { loadResolveSerieContext } from '@/valeurAvancement/loadResolveSerieContext'
import { type PointInterne } from '@/valeurAvancement/serieCellule'

// Dernier point de la série d'un individu et le précédent, saisis ou agrégés :
// ce que la carte affiche en « valeur » et « valeur précédente ». Null sans valeur.
export const loadLastPoints = async ({
  indicateurId,
  individu,
  dateTrunc,
}: {
  indicateurId: string
  individu: IndividuRef
  dateTrunc: DateTrunc
}): Promise<{ last: PointInterne; previous: PointInterne | undefined } | null> => {
  const { serieOf } = await loadResolveSerieContext({
    indicateurId,
    individusCibles: [individu],
    dateTrunc,
    lastPointCount: 2,
  })
  const serie = serieOf(individu)
  const last = serie.at(-1)
  if (!last) return null
  return { last, previous: serie.at(-2) }
}
