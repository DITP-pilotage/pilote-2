import { type DateTrunc } from '@pilote/kpilote-shared/dates'
import {
  type ListDerniersTauxProgressionQuery,
  type DernierTauxProgressionApiModel,
  type DerniersTauxProgressionListApiModel,
} from '@pilote/kpilote-shared/valeurAvancement'
import { type Temporal } from '@js-temporal/polyfill'
import { ResultAsync } from 'neverthrow'

import { formatBucket } from '@/framework/bucket'
import { requireCurrentPrincipalId } from '@/framework/auth/userContext'
import { withConcurrency } from '@/framework/concurrency'
import { logger } from '@/framework/logger/logger'
import { db } from '@/framework/persistence/dbStore'
import { withIndicateurReadPermission } from '@/indicateur/permissions'
import { computeDernierTauxProgression } from '@/valeurAvancement/computeTauxProgressionPoints'
import { resolveIndividusCibles } from '@/valeurAvancement/resolveIndividusCibles'

const DEFAULT_DATE_TRUNC: DateTrunc = 'month'

type ListDerniersTauxProgressionParams = {
  query: ListDerniersTauxProgressionQuery
  // Date du jour : elle désigne la cible d'un individu qui n'a pas encore de valeur.
  today: Temporal.PlainDate
}

export const listDerniersTauxProgression = (
  params: ListDerniersTauxProgressionParams,
): ResultAsync<DerniersTauxProgressionListApiModel, never> =>
  ResultAsync.fromSafePromise(build(params))

const build = async ({
  query,
  today,
}: ListDerniersTauxProgressionParams): Promise<DerniersTauxProgressionListApiModel> => {
  const principalId = requireCurrentPrincipalId()

  const indicateurs = await db().indicateur.findMany({
    where: withIndicateurReadPermission({ publicId: { in: [...query.indicateurs] } }, principalId),
    select: { id: true, publicId: true, sensSouhaite: true },
  })
  const individusCibles = await resolveIndividusCibles({
    selectedPublicIds: query.individus,
    indicateurIds: indicateurs.map((indicateur) => indicateur.id),
  })

  const startedAt = performance.now()
  const dateTrunc = DEFAULT_DATE_TRUNC
  // Un contexte de résolution par indicateur : on borne ceux qui vivent en même temps.
  const resolved = await withConcurrency(
    indicateurs.map((indicateur) => async () => {
      const individu = individusCibles.get(indicateur.id)
      if (!individu) return null

      const dernierTaux = await computeDernierTauxProgression({
        indicateurId: indicateur.id,
        sensSouhaite: indicateur.sensSouhaite,
        individu,
        dateTrunc,
        today,
      })
      if (!dernierTaux) return null

      const item: DernierTauxProgressionApiModel = {
        indicateur: indicateur.publicId,
        individu: individu.publicId,
        tauxProgression: dernierTaux.tauxProgression,
        valeurCible: dernierTaux.valeurCible.toNumber(),
        dateCible: formatBucket(dernierTaux.dateCible),
        valeurInitiale: dernierTaux.valeurInitiale?.toNumber() ?? null,
        dateValeurInitiale: dernierTaux.dateValeurInitiale
          ? formatBucket(dernierTaux.dateValeurInitiale)
          : null,
      }
      return item
    }),
  )

  const items = resolved.filter((item) => item !== null)

  logger.info(
    {
      event: 'valeurAvancement.listDerniersTauxProgression.timing',
      individus: query.individus ?? null,
      nbIndicateursDemandes: query.indicateurs.length,
      nbIndicateursAccessibles: indicateurs.length,
      nbItems: items.length,
      durationMs: Math.round(performance.now() - startedAt),
    },
    'listDerniersTauxProgression computed',
  )
  return { items }
}
