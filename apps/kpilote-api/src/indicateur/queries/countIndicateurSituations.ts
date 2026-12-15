import { type CountIndicateurSituationsQuery } from '@pilote/kpilote-shared/indicateur'
import {
  ALERTES_INDICATEUR,
  countSituations,
  type SituationCountsApiModel,
} from '@pilote/kpilote-shared/situation'
import { ResultAsync } from 'neverthrow'

import { logger } from '@/framework/logger/logger'
import { db } from '@/framework/persistence/dbStore'
import { buildIndicateursWhere } from '@/indicateur/buildIndicateursWhere'
import { loadIndicateurSituations } from '@/indicateur/loadIndicateurSituations'

type CountIndicateurSituationsParams = {
  query: CountIndicateurSituationsQuery
}

export const countIndicateurSituations = (
  params: CountIndicateurSituationsParams,
): ResultAsync<SituationCountsApiModel, never> => ResultAsync.fromSafePromise(build(params))

const build = async ({
  query,
}: CountIndicateurSituationsParams): Promise<SituationCountsApiModel> => {
  const startedAt = performance.now()
  const where = buildIndicateursWhere(query)
  const [situations, scopeTotal] = await Promise.all([
    loadIndicateurSituations({ where, individus: query.individus, alertes: ALERTES_INDICATEUR }),
    db().indicateur.count({ where }),
  ])
  const counts = countSituations({
    situations: [...situations.values()],
    filters: { confiances: query.confiances ?? [], alertes: query.alertes ?? [] },
  })
  logger.info(
    {
      event: 'indicateur.countIndicateurSituations.timing',
      individus: query.individus ?? null,
      nbIndicateursLisibles: counts.total,
      durationMs: Math.round(performance.now() - startedAt),
    },
    'countIndicateurSituations computed',
  )
  return { ...counts, scopeTotal }
}
