import {
  type DernierNiveauConfianceApiModel,
  type DerniersNiveauxConfianceListApiModel,
  type ListDerniersNiveauxConfianceQuery,
} from '@pilote/kpilote-shared/niveauConfiance'
import { ResultAsync } from 'neverthrow'

import { requireCurrentPrincipalId } from '@/framework/auth/userContext'
import { db } from '@/framework/persistence/dbStore'
import { withIndicateurReadPermission } from '@/indicateur/permissions'
import { loadDerniersNiveauxConfiance } from '@/niveauConfiance/loadDerniersNiveauxConfiance'
import { resolveIndividusCibles } from '@/valeurAvancement/resolveIndividusCibles'

type ListDerniersNiveauxConfianceParams = {
  query: ListDerniersNiveauxConfianceQuery
}

export const listDerniersNiveauxConfiance = (
  params: ListDerniersNiveauxConfianceParams,
): ResultAsync<DerniersNiveauxConfianceListApiModel, never> =>
  ResultAsync.fromSafePromise(build(params))

const build = async ({
  query,
}: ListDerniersNiveauxConfianceParams): Promise<DerniersNiveauxConfianceListApiModel> => {
  const principalId = requireCurrentPrincipalId()

  const indicateurs = await db().indicateur.findMany({
    where: withIndicateurReadPermission({ publicId: { in: [...query.indicateurs] } }, principalId),
    select: { id: true, publicId: true },
  })
  const individusCibles = await resolveIndividusCibles({
    selectedPublicIds: query.individus,
    indicateurIds: indicateurs.map((indicateur) => indicateur.id),
  })
  const lectures = indicateurs.flatMap((indicateur) => {
    const individu = individusCibles.get(indicateur.id)
    return individu ? [{ indicateur, individu }] : []
  })
  const indiceOf = await loadDerniersNiveauxConfiance(
    lectures.map(({ indicateur, individu }) => ({
      indicateurId: indicateur.id,
      individuId: individu.id,
    })),
  )

  const items = lectures.flatMap(({ indicateur, individu }) => {
    const indice = indiceOf({ indicateurId: indicateur.id, individuId: individu.id })
    if (!indice) return []
    const item: DernierNiveauConfianceApiModel = {
      indicateur: indicateur.publicId,
      individu: individu.publicId,
      indice,
    }
    return [item]
  })
  return { items }
}
