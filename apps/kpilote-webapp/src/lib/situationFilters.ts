import {
  type ConfianceSituation,
  confianceSituationSchema,
  type SituationFilters,
} from '@pilote/kpilote-shared/situation'
import { joinCsv, splitCsv } from '@pilote/kpilote-shared/texte'
import { xor } from 'es-toolkit'
import { type z } from 'zod'

// Filtres du bloc « En un coup d'œil », portés par l'URL du tableau de bord
// (`?confiances=OBJECTIF_COMPROMIS,NON_RENSEIGNE`) comme la sélection d'individus.
export type SituationFiltersSearch = {
  confiances?: string | undefined
}

const readCsv = <T extends string>({
  csv,
  schema,
}: {
  csv: string | undefined
  schema: z.ZodType<T>
}): T[] =>
  splitCsv(csv).flatMap((valeur) => {
    const parsed = schema.safeParse(valeur)
    return parsed.success ? [parsed.data] : []
  })

export const readSituationFilters = (search: SituationFiltersSearch): SituationFilters => ({
  confiances: readCsv({ csv: search.confiances, schema: confianceSituationSchema }),
})

export const toggleConfiance = ({
  filters,
  confiance,
}: {
  filters: SituationFilters
  confiance: ConfianceSituation
}): SituationFilters => ({
  ...filters,
  confiances: xor(filters.confiances, [confiance]),
})

// Ordre fixe des catégories : un même filtre donne une même URL et une même clé de cache.
export const writeSituationFilters = (filters: SituationFilters): SituationFiltersSearch => ({
  confiances: joinCsv(
    confianceSituationSchema.options.filter((confiance) => filters.confiances.includes(confiance)),
  ),
})
