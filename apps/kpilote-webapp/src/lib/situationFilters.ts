import {
  type ConfianceSituation,
  confianceSituationSchema,
  type SituationFilters,
} from '@pilote/kpilote-shared/situation'
import { joinCsv, splitCsvOf } from '@pilote/kpilote-shared/texte'
import { xor } from 'es-toolkit'

// Filtres du bloc « En un coup d'œil », portés par l'URL du tableau de bord
// (`?confiances=OBJECTIF_COMPROMIS,NON_RENSEIGNE`) comme la sélection d'individus.
export const NO_SITUATION_FILTER: SituationFilters = { confiances: [] }

export type SituationFiltersSearch = {
  confiances?: string | undefined
}

export const readSituationFilters = (search: SituationFiltersSearch): SituationFilters => ({
  confiances: splitCsvOf({ csv: search.confiances, schema: confianceSituationSchema }),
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
