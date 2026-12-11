import { type DateTrunc, today } from '@pilote/kpilote-shared/dates'
import { displayedDifferenceSign, interpretDifference } from '@pilote/kpilote-shared/interpretation'
import {
  ALERTES_INDICATEUR,
  type AlerteIndicateur,
  CONFIANCE_NON_RENSEIGNEE,
  type IndicateurSituation,
} from '@pilote/kpilote-shared/situation'
import { groupBy } from 'es-toolkit'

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

const ALERTE_CHECKS: Record<AlerteIndicateur, (lecture: Lecture) => Promise<boolean>> = {
  EVOLUTION_DEFAVORABLE: hasEvolutionDefavorable,
  CIBLE_MANQUANTE: hasCibleManquante,
}

// Situation de chaque indicateur lisible du périmètre, sur son individu lu,
// avec les mêmes lectures que la carte indicateur. Un indicateur sans individu
// lu est absent de la Map. Clé : id interne de l'indicateur.
// Seules les `alertes` demandées sont évaluées : chacune résout une série par
// indicateur, et une liste filtrée n'a besoin que des alertes qu'elle filtre.
export const loadIndicateurSituations = async ({
  where,
  individus,
  alertes,
}: {
  where: Prisma.IndicateurWhereInput
  individus: ReadonlyArray<string> | undefined
  alertes: ReadonlyArray<AlerteIndicateur>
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
  // Chaque alerte une seule fois, quel que soit le nombre de fois où la requête la répète.
  const wantedAlertes = ALERTES_INDICATEUR.filter((alerte) => alertes.includes(alerte))
  const checks = lectures.flatMap((lecture) => wantedAlertes.map((alerte) => ({ lecture, alerte })))
  const [indiceByIndicateur, results] = await Promise.all([
    loadDerniersNiveauxConfiance(
      lectures.map(({ indicateur, individu }) => ({
        indicateurId: indicateur.id,
        individuId: individu.id,
      })),
    ),
    // Une tâche par indicateur et par alerte, dans une seule file : chacune ouvre
    // un contexte de résolution, on borne ceux qui vivent en même temps.
    withConcurrency(
      checks.map(({ lecture, alerte }) => async () => ({
        indicateurId: lecture.indicateur.id,
        alerte,
        isRaised: await ALERTE_CHECKS[alerte](lecture),
      })),
    ),
  ])
  const raisedByIndicateur = groupBy(
    results.filter((result) => result.isRaised),
    (result) => result.indicateurId,
  )
  return new Map(
    lectures.map(({ indicateur }) => [
      indicateur.id,
      {
        confiance: indiceByIndicateur.get(indicateur.id) ?? CONFIANCE_NON_RENSEIGNEE,
        alertes: (raisedByIndicateur[indicateur.id] ?? []).map((result) => result.alerte),
      },
    ]),
  )
}
