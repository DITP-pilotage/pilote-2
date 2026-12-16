import { z } from 'zod'

// Une requête SQL typée dont le premier paramètre est la liste des indicateurs lus
// (`getValeursTronqueesForIndividus`, `getObjectifsTronquesForIndividus`).
const indicateurQuerySchema = z.object({
  values: z.tuple([z.array(z.string())]).rest(z.unknown()),
})

// Le nombre de requêtes, parmi les appels d'un espion de `$queryRawTyped`, qui lisent un
// des indicateurs donnés. L'espion se pose sur le client Prisma que partagent les
// transactions des tests : il voit aussi les requêtes des tests qui tournent en même
// temps, que ce filtre écarte.
export const countIndicateurQueries = ({
  calls,
  indicateurIds,
}: {
  calls: ReadonlyArray<ReadonlyArray<unknown>>
  indicateurIds: ReadonlyArray<string>
}): number =>
  calls.filter(([query]) => {
    const read = indicateurQuerySchema.safeParse(query).data?.values[0] ?? []
    return read.some((indicateurId) => indicateurIds.includes(indicateurId))
  }).length
