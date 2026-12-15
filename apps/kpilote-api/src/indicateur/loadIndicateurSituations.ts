import {
  CONFIANCE_NON_RENSEIGNEE,
  type IndicateurSituation,
} from '@pilote/kpilote-shared/situation'

import { db } from '@/framework/persistence/dbStore'
import { type Prisma } from '@/generated/prisma/client'
import { loadLastNiveauxConfiance } from '@/niveauConfiance/loadLastNiveauxConfiance'
import { resolveIndividusCibles } from '@/valeurAvancement/resolveIndividusCibles'

// Situation de chaque indicateur lisible du périmètre, sur son individu lu,
// avec les mêmes lectures que la carte indicateur. Un indicateur sans individu
// lu est absent de la Map. Clé : id interne de l'indicateur.
export const loadIndicateurSituations = async ({
  where,
  individus,
}: {
  where: Prisma.IndicateurWhereInput
  individus: ReadonlyArray<string> | undefined
}): Promise<ReadonlyMap<string, IndicateurSituation>> => {
  const indicateurs = await db().indicateur.findMany({ where, select: { id: true } })
  const individusCibles = await resolveIndividusCibles({
    selectedPublicIds: individus,
    indicateurIds: indicateurs.map((indicateur) => indicateur.id),
  })
  const readings = [...individusCibles].map(([indicateurId, individu]) => ({
    indicateurId,
    individuId: individu.id,
  }))
  const indiceOf = await loadLastNiveauxConfiance(readings)
  return new Map(
    readings.map((reading) => [
      reading.indicateurId,
      { confiance: indiceOf(reading) ?? CONFIANCE_NON_RENSEIGNEE },
    ]),
  )
}
