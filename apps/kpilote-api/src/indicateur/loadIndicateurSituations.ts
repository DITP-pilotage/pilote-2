import { type DateTrunc, today } from '@pilote/kpilote-shared/dates'
import { displayedDifferenceSign, interpretDifference } from '@pilote/kpilote-shared/interpretation'
import {
  type AlerteIndicateur,
  CONFIANCE_NON_RENSEIGNEE,
  type IndicateurSituation,
} from '@pilote/kpilote-shared/situation'

import { withConcurrency } from '@/framework/concurrency'
import { db } from '@/framework/persistence/dbStore'
import { type Prisma } from '@/generated/prisma/client'
import { type SensSouhaite } from '@/generated/prisma/enums'
import { loadDerniersNiveauxConfiance } from '@/niveauConfiance/loadDerniersNiveauxConfiance'
import { computeLatestTauxProgression } from '@/valeurAvancement/computeTauxProgressionPoints'
import { computeVariation } from '@/valeurAvancement/computeVariation'
import { loadDerniersPoints } from '@/valeurAvancement/loadDerniersPoints'
import { type IndividuRef } from '@/valeurAvancement/resolveSerieNoeud'
import { resolveIndividusCibles } from '@/valeurAvancement/resolveIndividusCibles'

// Même découpage que la carte indicateur (`GET /dernieres-valeurs`).
const DATE_TRUNC: DateTrunc = 'month'

type Lecture = {
  indicateur: { id: string; sensSouhaite: SensSouhaite; cibleAttendue: boolean }
  individu: IndividuRef
}

// L'écart se lit tel que la carte l'affiche : un écart arrondi à « 0 » est stable.
const hasEvolutionDefavorable = async ({ indicateur, individu }: Lecture): Promise<boolean> => {
  const points = await loadDerniersPoints({
    indicateurId: indicateur.id,
    individu,
    dateTrunc: DATE_TRUNC,
  })
  if (!points?.previous) return false
  const variation = computeVariation([points.last, points.previous])
  if (variation === null) return false
  const interpretation = interpretDifference({
    difference: displayedDifferenceSign(variation),
    sensSouhaite: indicateur.sensSouhaite,
  })
  return interpretation === 'unfavorable'
}

// Même lecture que le bloc « Cible » de la carte : sans dernier taux ni cible du
// jour, la cible attendue manque. Une cible à zéro est renseignée.
const hasCibleManquante = async ({ indicateur, individu }: Lecture): Promise<boolean> => {
  if (!indicateur.cibleAttendue) return false
  const latestTaux = await computeLatestTauxProgression({
    indicateurId: indicateur.id,
    sensSouhaite: indicateur.sensSouhaite,
    individu,
    dateTrunc: DATE_TRUNC,
    today: today(),
  })
  return latestTaux === null
}

const loadAlertes = async (lecture: Lecture): Promise<ReadonlyArray<AlerteIndicateur>> => {
  const [evolutionDefavorable, cibleManquante] = await Promise.all([
    hasEvolutionDefavorable(lecture),
    hasCibleManquante(lecture),
  ])
  return [
    ...(evolutionDefavorable ? (['EVOLUTION_DEFAVORABLE'] as const) : []),
    ...(cibleManquante ? (['CIBLE_MANQUANTE'] as const) : []),
  ]
}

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
  const indicateurs = await db().indicateur.findMany({
    where,
    select: { id: true, sensSouhaite: true, cibleAttendue: true },
  })
  const individusCibles = await resolveIndividusCibles({
    selectedPublicIds: individus,
    indicateurIds: indicateurs.map((indicateur) => indicateur.id),
  })
  const lectures: Lecture[] = indicateurs.flatMap((indicateur) => {
    const individu = individusCibles.get(indicateur.id)
    return individu ? [{ indicateur, individu }] : []
  })
  const [indiceByIndicateur, alertesByLecture] = await Promise.all([
    loadDerniersNiveauxConfiance(
      lectures.map(({ indicateur, individu }) => ({
        indicateurId: indicateur.id,
        individuId: individu.id,
      })),
    ),
    // Un contexte de résolution par indicateur : on borne ceux qui vivent en même temps.
    withConcurrency(lectures.map((lecture) => () => loadAlertes(lecture))),
  ])
  return new Map(
    lectures.map(({ indicateur }, index) => [
      indicateur.id,
      {
        confiance: indiceByIndicateur.get(indicateur.id) ?? CONFIANCE_NON_RENSEIGNEE,
        alertes: alertesByLecture[index] ?? [],
      },
    ]),
  )
}
