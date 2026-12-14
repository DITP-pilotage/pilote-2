import {
  type AlerteIndicateur,
  alerteIndicateurSchema,
  type ConfianceSituation,
  confianceSituationSchema,
  type SituationFilters,
} from '@pilote/kpilote-shared/situation'
import { joinCsv, splitCsvOf } from '@pilote/kpilote-shared/texte'
import { xor } from 'es-toolkit'

// Filtres du bloc « En un coup d'œil », portés par l'URL du tableau de bord
// (`?confiances=OBJECTIF_COMPROMIS&alertes=EVOLUTION_DEFAVORABLE`) comme la
// sélection d'individus.
export const NO_SITUATION_FILTER: SituationFilters = { confiances: [], alertes: [] }

export type SituationFiltersSearch = {
  confiances?: string | undefined
  alertes?: string | undefined
}

export const readSituationFilters = (search: SituationFiltersSearch): SituationFilters => ({
  confiances: splitCsvOf({ csv: search.confiances, schema: confianceSituationSchema }),
  alertes: splitCsvOf({ csv: search.alertes, schema: alerteIndicateurSchema }),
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

export const toggleAlerte = ({
  filters,
  alerte,
}: {
  filters: SituationFilters
  alerte: AlerteIndicateur
}): SituationFilters => ({
  ...filters,
  alertes: xor(filters.alertes, [alerte]),
})

// Ordre fixe des catégories : un même filtre donne une même URL et une même clé de cache.
export const writeSituationFilters = (filters: SituationFilters): SituationFiltersSearch => ({
  confiances: joinCsv(
    confianceSituationSchema.options.filter((confiance) => filters.confiances.includes(confiance)),
  ),
  alertes: joinCsv(
    alerteIndicateurSchema.options.filter((alerte) => filters.alertes.includes(alerte)),
  ),
})
