import { type IndiceConfiance } from '@/generated/prisma/enums'
import { db } from '@/framework/persistence/dbStore'
import { getDerniersNiveauxConfiance } from '@/generated/prisma/sql'

// Dernier indice publié de chaque indicateur sur son individu lu : une lecture
// au plus par indicateur. Un indicateur sans niveau publié est absent de la Map.
export const loadDerniersNiveauxConfiance = async (
  lectures: ReadonlyArray<{ indicateurId: string; individuId: string }>,
): Promise<ReadonlyMap<string, IndiceConfiance>> => {
  if (lectures.length === 0) return new Map()
  const niveaux = await db().$queryRawTyped(
    getDerniersNiveauxConfiance(
      lectures.map((lecture) => lecture.indicateurId),
      lectures.map((lecture) => lecture.individuId),
    ),
  )
  return new Map(niveaux.map((niveau) => [niveau.indicateurId, niveau.indice]))
}
