import { groupBy, uniq } from 'es-toolkit'

import { db } from '@/framework/persistence/dbStore'
import { type IndicateurAxeModel, type ModaliteModel } from '@/generated/prisma/models'

export type AxesIndicateur = {
  declarations: ReadonlyArray<IndicateurAxeModel>
  modalites: ReadonlyArray<ModaliteModel>
}

// Les axes déclarés par l'indicateur, dans leur ordre, et toutes leurs modalités.
export const loadAxesIndicateur = async (indicateurId: string): Promise<AxesIndicateur> => {
  const declarations = await db().indicateurAxe.findMany({
    where: { indicateurId },
    orderBy: { ordre: 'asc' },
  })
  if (declarations.length === 0) return { declarations, modalites: [] }
  const modalites = await db().modalite.findMany({
    where: { axeId: { in: declarations.map((declaration) => declaration.axeId) } },
  })
  return { declarations, modalites }
}

// Les axes de plusieurs indicateurs, en deux requêtes : une lecture groupée les lit
// pour tous ses indicateurs.
export const loadAxesByIndicateur = async (
  indicateurIds: ReadonlyArray<string>,
): Promise<ReadonlyMap<string, AxesIndicateur>> => {
  const declarations = await db().indicateurAxe.findMany({
    where: { indicateurId: { in: [...indicateurIds] } },
    orderBy: { ordre: 'asc' },
  })
  const axeIds = uniq(declarations.map((declaration) => declaration.axeId))
  const modalites =
    axeIds.length === 0 ? [] : await db().modalite.findMany({ where: { axeId: { in: axeIds } } })
  const declarationsByIndicateur = groupBy(declarations, (declaration) => declaration.indicateurId)
  const modalitesByAxe = groupBy(modalites, (modalite) => modalite.axeId)
  return new Map(
    indicateurIds.map((indicateurId) => {
      const indicateurDeclarations = declarationsByIndicateur[indicateurId] ?? []
      return [
        indicateurId,
        {
          declarations: indicateurDeclarations,
          modalites: indicateurDeclarations.flatMap(
            (declaration) => modalitesByAxe[declaration.axeId] ?? [],
          ),
        },
      ]
    }),
  )
}
