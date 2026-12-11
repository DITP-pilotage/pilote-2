import { type DateTrunc } from '@pilote/kpilote-shared/dates'
import { FEATURE_TABLEAU_VALEURS } from '@pilote/kpilote-shared/feature'
import {
  type ListValeursByIndividuQuery,
  type ValeursByIndividuListApiModel,
} from '@pilote/kpilote-shared/valeurAvancement'
import { keyBy, uniq } from 'es-toolkit'
import { err, ok, type Result, ResultAsync } from 'neverthrow'

import { type ResolveSelectionError, resolveSelection } from '@/axe/resolveSelection'
import { isFeatureActive } from '@/feature/isFeatureActive'
import { requireCurrentPrincipalId } from '@/framework/auth/userContext'
import { NotFoundError } from '@/framework/errors/AppError'
import { db } from '@/framework/persistence/dbStore'
import { loadIndividusByPublicId } from '@/indicateur/loadIndicateurIndividuContext'
import { withIndicateurReadPermission } from '@/indicateur/permissions'
import { loadResolveSerieContext } from '@/valeurAvancement/loadResolveSerieContext'
import { toValeurAvancementSummaryApiModel } from '@/valeurAvancement/utils'

const DEFAULT_DATE_TRUNC: DateTrunc = 'month'

const performList = async ({
  indicateurPublicId,
  params,
}: {
  indicateurPublicId: string
  params: ListValeursByIndividuQuery
}): Promise<Result<ValeursByIndividuListApiModel, ResolveSelectionError>> => {
  // Feature inactive : l'endpoint n'existe pas encore pour ce principal.
  if (!(await isFeatureActive(FEATURE_TABLEAU_VALEURS))) {
    throw new NotFoundError('La lecture des valeurs par individu n’est pas activée.')
  }
  const principalId = requireCurrentPrincipalId()
  const indicateur = await db().indicateur.findFirstOrThrow({
    where: withIndicateurReadPermission({ publicId: indicateurPublicId }, principalId),
    select: { id: true },
  })
  const selection = await resolveSelection({
    indicateurId: indicateur.id,
    modalitePublicIds: params.modalites ?? [],
  })
  if (selection.isErr()) return err(selection.error)

  const individus = await loadIndividusByPublicId(params.individus)
  if (individus.length === 0) return ok({ items: [] })
  const { serieOf } = await loadResolveSerieContext({
    indicateurId: indicateur.id,
    individusCibles: individus,
    dateTrunc: params.dateTrunc ?? DEFAULT_DATE_TRUNC,
    selection: selection.value,
  })
  // Dans l'ordre demandé : `loadIndividusByPublicId` rend celui de la base.
  const individuByPublicId = keyBy(individus, (individu) => individu.publicId)
  return ok({
    items: uniq(params.individus).flatMap((publicId) => {
      const individu = individuByPublicId[publicId]
      const serie = individu ? serieOf(individu) : []
      if (serie.length === 0) return []
      return [
        {
          individu: publicId,
          valeurs: serie.map((point) =>
            toValeurAvancementSummaryApiModel({
              indicateurPublicId,
              individuPublicId: publicId,
              point,
            }),
          ),
        },
      ]
    }),
  })
}

// Les séries de plusieurs individus sur une même combinaison, calculées par le même moteur que
// `listValeursForIndicateur`, sans les contributions des points dérivés : comparer des individus
// agrégés les répéterait sur chaque point, pour chaque enfant.
export const listValeursByIndividu = ({
  indicateurPublicId,
  params,
}: {
  indicateurPublicId: string
  params: ListValeursByIndividuQuery
}): ResultAsync<ValeursByIndividuListApiModel, ResolveSelectionError> =>
  new ResultAsync(performList({ indicateurPublicId, params }))
