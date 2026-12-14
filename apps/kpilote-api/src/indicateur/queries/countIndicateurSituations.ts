import { type CountIndicateurSituationsQuery } from '@pilote/kpilote-shared/indicateur'
import { countSituations, type SituationCountsApiModel } from '@pilote/kpilote-shared/situation'
import { ResultAsync } from 'neverthrow'

import { logger } from '@/framework/logger/logger'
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
  const situations = await loadIndicateurSituations({
    where: buildIndicateursWhere(query),
    individus: query.individus,
  })
  const counts = countSituations({
    situations: [...situations.values()],
    filters: { confiances: query.confiances ?? [] },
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
  return counts
}
