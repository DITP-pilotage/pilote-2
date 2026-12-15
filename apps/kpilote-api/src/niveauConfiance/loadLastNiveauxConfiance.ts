import { keyBy } from 'es-toolkit'

import { db } from '@/framework/persistence/dbStore'
import { type IndiceConfiance } from '@/generated/prisma/enums'
import { getDerniersNiveauxConfiance } from '@/generated/prisma/sql'

type Reading = { indicateurId: string; individuId: string }

const keyOf = ({ indicateurId, individuId }: Reading): string => `${indicateurId}:${individuId}`

// Dernier indice publié de chaque couple (indicateur, individu) demandé. Un couple
// sans niveau publié rend `undefined`.
export const loadLastNiveauxConfiance = async (
  readings: ReadonlyArray<Reading>,
): Promise<(reading: Reading) => IndiceConfiance | undefined> => {
  if (readings.length === 0) return () => undefined
  const niveaux = await db().$queryRawTyped(
    getDerniersNiveauxConfiance(
      readings.map((reading) => reading.indicateurId),
      readings.map((reading) => reading.individuId),
    ),
  )
  const niveauByKey = keyBy(niveaux, keyOf)
  return (reading) => niveauByKey[keyOf(reading)]?.indice
}
