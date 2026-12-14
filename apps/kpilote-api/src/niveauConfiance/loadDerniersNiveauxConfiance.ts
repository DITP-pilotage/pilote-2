import { keyBy } from 'es-toolkit'

import { db } from '@/framework/persistence/dbStore'
import { type IndiceConfiance } from '@/generated/prisma/enums'
import { getDerniersNiveauxConfiance } from '@/generated/prisma/sql'

type Lecture = { indicateurId: string; individuId: string }

const keyOf = ({ indicateurId, individuId }: Lecture): string => `${indicateurId}:${individuId}`

// Dernier indice publié de chaque couple (indicateur, individu) demandé. Un couple
// sans niveau publié rend `undefined`.
export const loadDerniersNiveauxConfiance = async (
  lectures: ReadonlyArray<Lecture>,
): Promise<(lecture: Lecture) => IndiceConfiance | undefined> => {
  if (lectures.length === 0) return () => undefined
  const niveaux = await db().$queryRawTyped(
    getDerniersNiveauxConfiance(
      lectures.map((lecture) => lecture.indicateurId),
      lectures.map((lecture) => lecture.individuId),
    ),
  )
  const niveauByKey = keyBy(niveaux, keyOf)
  return (lecture) => niveauByKey[keyOf(lecture)]?.indice
}
