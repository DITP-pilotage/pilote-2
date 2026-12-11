import {
  CONFIANCE_NON_RENSEIGNEE,
  type IndicateurSituation,
} from '@pilote/kpilote-shared/situation'

import { db } from '@/framework/persistence/dbStore'
import { type Prisma } from '@/generated/prisma/client'
import { loadDerniersNiveauxConfiance } from '@/niveauConfiance/loadDerniersNiveauxConfiance'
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
  const lectures = [...individusCibles].map(([indicateurId, individu]) => ({
    indicateurId,
    individuId: individu.id,
  }))
  const indiceByIndicateur = await loadDerniersNiveauxConfiance(lectures)
  return new Map(
    lectures.map(({ indicateurId }) => [
      indicateurId,
      { confiance: indiceByIndicateur.get(indicateurId) ?? CONFIANCE_NON_RENSEIGNEE },
    ]),
  )
}
