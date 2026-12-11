import {
  type ConfianceSituation,
  confianceSituationSchema,
  type SituationFilters,
} from '@pilote/kpilote-shared/situation'
import { joinCsv, splitCsv } from '@pilote/kpilote-shared/texte'

// Filtres du bloc « En un coup d'œil », portés par l'URL du tableau de bord
// (`?confiances=OBJECTIF_COMPROMIS,NON_RENSEIGNE`) comme la sélection d'individus.
export type SituationFiltersSearch = { confiances?: string | undefined }

export const readSituationFilters = (search: SituationFiltersSearch): SituationFilters => ({
  confiances: splitCsv(search.confiances).flatMap((valeur) => {
    const parsed = confianceSituationSchema.safeParse(valeur)
    return parsed.success ? [parsed.data] : []
  }),
})

export const toggleConfiance = ({
  filters,
  confiance,
}: {
  filters: SituationFilters
  confiance: ConfianceSituation
}): SituationFilters => ({
  ...filters,
  confiances: filters.confiances.includes(confiance)
    ? filters.confiances.filter((selected) => selected !== confiance)
    : [...filters.confiances, confiance],
})

// Ordre fixe des catégories : un même filtre donne une même URL et une même clé de cache.
export const writeSituationFilters = (filters: SituationFilters): SituationFiltersSearch => ({
  confiances: joinCsv(
    confianceSituationSchema.options.filter((confiance) => filters.confiances.includes(confiance)),
  ),
})

export const hasSituationFilter = (filters: SituationFilters): boolean =>
  filters.confiances.length > 0
