import {
  type DerniersNiveauxConfianceIndividusListApiModel,
  type ListDerniersNiveauxConfianceForIndicateurQuery,
} from '@pilote/kpilote-shared/niveauConfiance'
import { keyBy } from 'es-toolkit'
import { ResultAsync } from 'neverthrow'

import { requireCurrentPrincipalId } from '@/framework/auth/userContext'
import { db } from '@/framework/persistence/dbStore'
import { getDerniersNiveauxConfiance } from '@/generated/prisma/sql'
import { withIndicateurReadPermission } from '@/indicateur/permissions'

type ListDerniersNiveauxConfianceForIndicateurParams = {
  indicateurPublicId: string
  query: ListDerniersNiveauxConfianceForIndicateurQuery
}

export const listDerniersNiveauxConfianceForIndicateur = (
  params: ListDerniersNiveauxConfianceForIndicateurParams,
): ResultAsync<DerniersNiveauxConfianceIndividusListApiModel, never> =>
  ResultAsync.fromSafePromise(build(params))

const build = async ({
  indicateurPublicId,
  query,
}: ListDerniersNiveauxConfianceForIndicateurParams): Promise<DerniersNiveauxConfianceIndividusListApiModel> => {
  const principalId = requireCurrentPrincipalId()

  const indicateur = await db().indicateur.findFirstOrThrow({
    where: withIndicateurReadPermission({ publicId: indicateurPublicId }, principalId),
  })
  const referentiel = await db().referentiel.findUniqueOrThrow({
    where: { publicId: query.referentiel },
    include: { individus: { orderBy: { publicId: 'asc' } } },
  })
  if (referentiel.individus.length === 0) return { items: [] }

  // La requête lit des couples (indicateur, individu) : l'indicateur se répète
  // en face de chaque individu du référentiel.
  const niveaux = await db().$queryRawTyped(
    getDerniersNiveauxConfiance(
      referentiel.individus.map(() => indicateur.id),
      referentiel.individus.map((individu) => individu.id),
    ),
  )
  const niveauByIndividuId = keyBy(niveaux, (niveau) => niveau.individuId)

  const items = referentiel.individus.flatMap((individu) => {
    const niveau = niveauByIndividuId[individu.id]
    if (!niveau) return []
    return [{ individu: individu.publicId, indice: niveau.indice }]
  })
  return { items }
}
