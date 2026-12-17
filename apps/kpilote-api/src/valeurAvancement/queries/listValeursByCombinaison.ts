import { type DateTrunc } from '@pilote/kpilote-shared/dates'
import { FEATURE_TABLEAU_VALEURS } from '@pilote/kpilote-shared/feature'
import {
  type ListValeursByCombinaisonQuery,
  MAX_COMBINAISONS_PAR_LECTURE,
  type ValeursByCombinaisonListApiModel,
  type ValeursCombinaisonApiModel,
} from '@pilote/kpilote-shared/valeurAvancement'
import { groupBy, keyBy, mapValues, sortBy, zip } from 'es-toolkit'
import { err, ok, type Result, ResultAsync } from 'neverthrow'

import { loadAxesIndicateur } from '@/axe/loadAxesIndicateur'
import { type Selection } from '@/axe/modalites'
import { isFeatureActive } from '@/feature/isFeatureActive'
import { requireCurrentPrincipalId } from '@/framework/auth/userContext'
import { NotFoundError } from '@/framework/errors/AppError'
import { db } from '@/framework/persistence/dbStore'
import { loadIndividusByPublicId } from '@/indicateur/loadIndicateurIndividuContext'
import { withIndicateurReadPermission } from '@/indicateur/permissions'
import { loadSeriesBySelection } from '@/valeurAvancement/loadResolveSerieContext'
import { toValeurAvancementSummaryApiModel } from '@/valeurAvancement/utils'

const DEFAULT_DATE_TRUNC: DateTrunc = 'month'

export type ListValeursByCombinaisonError = {
  type: 'TROP_DE_COMBINAISONS'
  combinaisons: number
  max: number
}

// Toutes les sélections du cube : pour chaque axe, la marginale (axe absent de la sélection) ou
// l'une de ses modalités, feuille ou parente.
const buildSelections = ({
  axeIds,
  modaliteIdsByAxe,
}: {
  axeIds: ReadonlyArray<string>
  modaliteIdsByAxe: Readonly<Record<string, ReadonlyArray<string>>>
}): Selection[] =>
  axeIds.reduce<Selection[]>(
    (selections, axeId) =>
      selections.flatMap((selection) => [
        selection,
        ...(modaliteIdsByAxe[axeId] ?? []).map((modaliteId) =>
          new Map(selection).set(axeId, modaliteId),
        ),
      ]),
    [new Map()],
  )

const countCombinaisons = ({
  axeIds,
  modaliteIdsByAxe,
}: {
  axeIds: ReadonlyArray<string>
  modaliteIdsByAxe: Readonly<Record<string, ReadonlyArray<string>>>
}): number =>
  axeIds.reduce((total, axeId) => total * ((modaliteIdsByAxe[axeId]?.length ?? 0) + 1), 1)

const performList = async ({
  indicateurPublicId,
  params,
}: {
  indicateurPublicId: string
  params: ListValeursByCombinaisonQuery
}): Promise<Result<ValeursByCombinaisonListApiModel, ListValeursByCombinaisonError>> => {
  // Feature inactive : l'endpoint n'existe pas encore pour ce principal.
  if (!(await isFeatureActive(FEATURE_TABLEAU_VALEURS))) {
    throw new NotFoundError('La lecture des valeurs par combinaison n’est pas activée.')
  }
  const principalId = requireCurrentPrincipalId()
  const indicateur = await db().indicateur.findFirstOrThrow({
    where: withIndicateurReadPermission({ publicId: indicateurPublicId }, principalId),
    select: { id: true },
  })
  const [individu] = await loadIndividusByPublicId([params.individu])
  if (!individu) return ok({ items: [] })

  const axes = await loadAxesIndicateur(indicateur.id)
  const axeIds = axes.declarations.map((declaration) => declaration.axeId)
  // Triées : l'ordre des combinaisons de la réponse ne dépend pas de celui de la base.
  const modaliteIdsByAxe = mapValues(
    groupBy(
      sortBy(axes.modalites, [(modalite) => modalite.publicId]),
      (modalite) => modalite.axeId,
    ),
    (modalites) => modalites.map((modalite) => modalite.id),
  )
  const combinaisons = countCombinaisons({ axeIds, modaliteIdsByAxe })
  if (combinaisons > MAX_COMBINAISONS_PAR_LECTURE) {
    return err({ type: 'TROP_DE_COMBINAISONS', combinaisons, max: MAX_COMBINAISONS_PAR_LECTURE })
  }

  const selections = buildSelections({ axeIds, modaliteIdsByAxe })
  const series = await loadSeriesBySelection({
    indicateurId: indicateur.id,
    individu,
    dateTrunc: params.dateTrunc ?? DEFAULT_DATE_TRUNC,
    axes,
    selections,
  })
  const modaliteById = keyBy(axes.modalites, (modalite) => modalite.id)
  const items: ValeursCombinaisonApiModel[] = []
  for (const [selection, serie] of zip(selections, series)) {
    if (serie.length === 0) continue
    items.push({
      // Dans l'ordre de déclaration des axes.
      modalites: axeIds.flatMap((axeId) => {
        const modaliteId = selection.get(axeId)
        const modalite = modaliteId === undefined ? undefined : modaliteById[modaliteId]
        return modalite ? [modalite.publicId] : []
      }),
      valeurs: serie.map((point) =>
        toValeurAvancementSummaryApiModel({
          indicateurPublicId,
          individuPublicId: individu.publicId,
          point,
        }),
      ),
    })
  }
  return ok({ items })
}

// Les séries de toutes les combinaisons d'un individu (marginale, modalités parentes et
// feuilles, sur chaque axe), calculées par le même moteur que `listValeursForIndicateur`.
export const listValeursByCombinaison = ({
  indicateurPublicId,
  params,
}: {
  indicateurPublicId: string
  params: ListValeursByCombinaisonQuery
}): ResultAsync<ValeursByCombinaisonListApiModel, ListValeursByCombinaisonError> =>
  new ResultAsync(performList({ indicateurPublicId, params }))

export const describeListValeursByCombinaisonError = (
  error: ListValeursByCombinaisonError,
): { status: 400; message: string; details: Record<string, unknown> } => {
  switch (error.type) {
    case 'TROP_DE_COMBINAISONS':
      return {
        status: 400,
        message: `Les axes de l’indicateur donnent ${error.combinaisons} combinaisons, au-delà de la limite de ${error.max}.`,
        details: { combinaisons: error.combinaisons, max: error.max },
      }
  }
}
