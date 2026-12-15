import { type DateTrunc } from '@pilote/kpilote-shared/dates'
import { isUnfavorableVariation } from '@pilote/kpilote-shared/interpretation'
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
import { loadLastNiveauxConfiance } from '@/niveauConfiance/loadLastNiveauxConfiance'
import { loadResolveObjectifContext } from '@/objectifIndicateurIndividu/loadResolveObjectifContext'
import { resolveObjectifIndividu } from '@/objectifIndicateurIndividu/resolveObjectifIndividu'
import { computeVariation } from '@/valeurAvancement/computeVariation'
import { loadLastPoints } from '@/valeurAvancement/loadLastPoints'
import { type IndividuRef } from '@/valeurAvancement/resolveSerieNoeud'
import { resolveIndividusCibles } from '@/valeurAvancement/resolveIndividusCibles'

// Même découpage que la carte indicateur (`GET /dernieres-valeurs`).
const DATE_TRUNC: DateTrunc = 'month'

type Reading = {
  indicateur: {
    id: string
    publicId: string
    nom: string
    sensSouhaite: SensSouhaite
    cibleAttendue: boolean
  }
  individu: IndividuRef
}

const hasUnfavorableEvolution = async ({ indicateur, individu }: Reading): Promise<boolean> => {
  const points = await loadLastPoints({
    indicateurId: indicateur.id,
    individu,
    dateTrunc: DATE_TRUNC,
  })
  if (!points?.previous) return false
  const variation = computeVariation([points.last, points.previous])
  if (variation === null) return false
  return isUnfavorableVariation({ variation, sensSouhaite: indicateur.sensSouhaite })
}

// Même lecture que le bloc « Cible » de la carte : le dernier taux n'est nul que si
// l'individu lu n'a aucun objectif, saisi ou agrégé (l'objectif applicable retombe sur
// le dernier, même échu). On ne charge donc que les objectifs, sans la série. Une
// cible à zéro est renseignée.
const hasMissingCible = async ({ indicateur, individu }: Reading): Promise<boolean> => {
  if (!indicateur.cibleAttendue) return false
  const { ctx } = await loadResolveObjectifContext({
    indicateurId: indicateur.id,
    individusCibles: [individu],
    dateTrunc: DATE_TRUNC,
  })
  return resolveObjectifIndividu({ individuId: individu.id, ctx, cache: new Map() }).size === 0
}

const ALERTE_CHECKS: Record<AlerteIndicateur, (reading: Reading) => Promise<boolean>> = {
  EVOLUTION_DEFAVORABLE: hasUnfavorableEvolution,
  CIBLE_MANQUANTE: hasMissingCible,
}

// Situation de chaque indicateur lisible du périmètre, sur son individu lu,
// avec les mêmes lectures que la carte indicateur. Un indicateur sans individu
// lu est absent de la Map. Clé : id interne de l'indicateur.
// Seules les `alertes` demandées sont évaluées : chacune fait ses lectures par
// indicateur (la série pour l'évolution, les objectifs pour la cible), et une
// liste filtrée n'a besoin que des alertes qu'elle filtre.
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
    select: { id: true, publicId: true, nom: true, sensSouhaite: true, cibleAttendue: true },
  })
  const individusCibles = await resolveIndividusCibles({
    selectedPublicIds: individus,
    indicateurIds: indicateurs.map((indicateur) => indicateur.id),
  })
  const readings: Reading[] = indicateurs.flatMap((indicateur) => {
    const individu = individusCibles.get(indicateur.id)
    return individu ? [{ indicateur, individu }] : []
  })
  // Chaque alerte une seule fois, quel que soit le nombre de fois où la requête la répète.
  const wantedAlertes = ALERTES_INDICATEUR.filter((alerte) => alertes.includes(alerte))
  const checks = readings.flatMap((reading) => wantedAlertes.map((alerte) => ({ reading, alerte })))
  const [indiceOf, results] = await Promise.all([
    loadLastNiveauxConfiance(
      readings.map(({ indicateur, individu }) => ({
        indicateurId: indicateur.id,
        individuId: individu.id,
      })),
    ),
    // Une tâche par indicateur et par alerte, dans une seule file : chacune ouvre
    // ses lectures, on borne celles qui vivent en même temps.
    withConcurrency(
      checks.map(({ reading, alerte }) => async () => ({
        indicateurId: reading.indicateur.id,
        alerte,
        isRaised: await ALERTE_CHECKS[alerte](reading),
      })),
    ),
  ])
  const raisedByIndicateur = groupBy(
    results.filter((result) => result.isRaised),
    (result) => result.indicateurId,
  )
  return new Map(
    readings.map(({ indicateur, individu }) => [
      indicateur.id,
      {
        indicateur: { id: indicateur.publicId, nom: indicateur.nom },
        confiance:
          indiceOf({ indicateurId: indicateur.id, individuId: individu.id }) ??
          CONFIANCE_NON_RENSEIGNEE,
        alertes: (raisedByIndicateur[indicateur.id] ?? []).map((result) => result.alerte),
      },
    ]),
  )
}
