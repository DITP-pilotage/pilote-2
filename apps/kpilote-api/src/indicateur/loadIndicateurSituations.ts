import { type DateTrunc } from '@pilote/kpilote-shared/dates'
import { isUnfavorableVariation } from '@pilote/kpilote-shared/interpretation'
import {
  ALERTES_INDICATEUR,
  type AlerteIndicateur,
  CONFIANCE_NON_RENSEIGNEE,
  type IndicateurSituation,
} from '@pilote/kpilote-shared/situation'

import { db } from '@/framework/persistence/dbStore'
import { type Prisma } from '@/generated/prisma/client'
import { type SensSouhaite } from '@/generated/prisma/enums'
import {
  type IndicateurReading,
  loadReadingsHierarchy,
  type ReadingsHierarchy,
} from '@/indicateur/loadIndicateurIndividuContext'
import { loadLastNiveauxConfiance } from '@/niveauConfiance/loadLastNiveauxConfiance'
import { resolveObjectifsByIndicateur } from '@/objectifIndicateurIndividu/loadResolveObjectifContext'
import { computeVariation } from '@/valeurAvancement/computeVariation'
import { loadLastPointsByIndicateur } from '@/valeurAvancement/loadLastPointsByIndicateur'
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

// Comme la carte : le dernier point et le précédent de la série de l'individu lu.
const LAST_POINT_COUNT = 2

const readingOf = ({ indicateur, individu }: Reading): IndicateurReading => ({
  indicateurId: indicateur.id,
  individu,
})

type AlerteReader = (params: {
  readings: ReadonlyArray<Reading>
  hierarchy: ReadingsHierarchy
}) => Promise<ReadonlySet<string>>

// Les indicateurs dont la dernière évolution va contre le sens souhaité, en une lecture
// groupée des deux derniers points.
const withUnfavorableEvolution: AlerteReader = async ({ readings, hierarchy }) => {
  const pointsByIndicateur = await loadLastPointsByIndicateur({
    readings: readings.map(readingOf),
    hierarchy,
    dateTrunc: DATE_TRUNC,
    lastPointCount: LAST_POINT_COUNT,
  })
  const isUnfavorable = ({ indicateur }: Reading): boolean => {
    const serie = pointsByIndicateur.get(indicateur.id) ?? []
    const last = serie.at(-1)
    const previous = serie.at(-2)
    if (!last || !previous) return false
    const variation = computeVariation([last, previous])
    if (variation === null) return false
    return isUnfavorableVariation({ variation, sensSouhaite: indicateur.sensSouhaite })
  }
  return new Set(readings.filter(isUnfavorable).map(({ indicateur }) => indicateur.id))
}

// Même lecture que le bloc « Cible » de la carte : le dernier taux n'est nul que si
// l'individu lu n'a aucun objectif, saisi ou agrégé (l'objectif applicable retombe sur
// le dernier, même échu). On ne charge donc que les objectifs, sans la série, en une
// lecture groupée. Une cible à zéro est renseignée.
const withMissingCible: AlerteReader = async ({ readings, hierarchy }) => {
  const expected = readings.filter(({ indicateur }) => indicateur.cibleAttendue)
  const objectifsByIndicateur = await resolveObjectifsByIndicateur({
    readings: expected.map(readingOf),
    hierarchy,
    dateTrunc: DATE_TRUNC,
  })
  const isMissing = ({ indicateur }: Reading): boolean =>
    (objectifsByIndicateur.get(indicateur.id)?.size ?? 0) === 0
  return new Set(expected.filter(isMissing).map(({ indicateur }) => indicateur.id))
}

// Les indicateurs qui lèvent chaque alerte, par id interne.
const ALERTE_READERS: Record<AlerteIndicateur, AlerteReader> = {
  EVOLUTION_DEFAVORABLE: withUnfavorableEvolution,
  CIBLE_MANQUANTE: withMissingCible,
}

// Les alertes partagent la hiérarchie des lectures, chargée une fois. Elles se lisent
// l'une après l'autre : chacune borne déjà ses lectures (`withConcurrency`), les lancer
// ensemble doublerait les connexions prises au pool.
const loadRaisedIdsByAlerte = async ({
  readings,
  alertes,
}: {
  readings: ReadonlyArray<Reading>
  alertes: ReadonlyArray<AlerteIndicateur>
}): Promise<ReadonlyArray<{ alerte: AlerteIndicateur; raisedIds: ReadonlySet<string> }>> => {
  if (alertes.length === 0) return []
  const hierarchy = await loadReadingsHierarchy(readings.map(readingOf))
  const raisedIdsByAlerte: Array<{ alerte: AlerteIndicateur; raisedIds: ReadonlySet<string> }> = []
  for (const alerte of alertes) {
    raisedIdsByAlerte.push({
      alerte,
      raisedIds: await ALERTE_READERS[alerte]({ readings, hierarchy }),
    })
  }
  return raisedIdsByAlerte
}

// Situation de chaque indicateur lisible du périmètre, sur son individu lu,
// avec les mêmes lectures que la carte indicateur. Un indicateur sans individu
// lu est absent de la Map. Clé : id interne de l'indicateur.
// Seules les `alertes` demandées sont évaluées : chacune fait une lecture groupée pour
// tous les indicateurs (les deux derniers points pour l'évolution, les objectifs pour la
// cible), et une liste filtrée n'a besoin que des alertes qu'elle filtre.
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
  const [indiceOf, raisedIdsByAlerte] = await Promise.all([
    loadLastNiveauxConfiance(
      readings.map(({ indicateur, individu }) => ({
        indicateurId: indicateur.id,
        individuId: individu.id,
      })),
    ),
    loadRaisedIdsByAlerte({ readings, alertes: wantedAlertes }),
  ])
  return new Map(
    readings.map(({ indicateur, individu }) => [
      indicateur.id,
      {
        indicateur: { id: indicateur.publicId, nom: indicateur.nom },
        confiance:
          indiceOf({ indicateurId: indicateur.id, individuId: individu.id }) ??
          CONFIANCE_NON_RENSEIGNEE,
        alertes: raisedIdsByAlerte
          .filter(({ raisedIds }) => raisedIds.has(indicateur.id))
          .map(({ alerte }) => alerte),
      },
    ]),
  )
}
