import {
  type AlerteIndicateur,
  alerteIndicateurSchema,
  type ConfianceSituation,
  confianceSituationSchema,
  type SituationFilters,
} from '@pilote/kpilote-shared/situation'
import { joinCsv, splitCsv } from '@pilote/kpilote-shared/texte'
import { type z } from 'zod'

// Filtres du bloc « En un coup d'œil », portés par l'URL du tableau de bord
// (`?confiances=OBJECTIF_COMPROMIS&alertes=EVOLUTION_DEFAVORABLE`) comme la
// sélection d'individus.
export type SituationFiltersSearch = {
  confiances?: string | undefined
  alertes?: string | undefined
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
  alertes: readCsv({ csv: search.alertes, schema: alerteIndicateurSchema }),
})

const toggle = <T>({ values, value }: { values: ReadonlyArray<T>; value: T }): T[] =>
  values.includes(value) ? values.filter((selected) => selected !== value) : [...values, value]

export const toggleConfiance = ({
  filters,
  confiance,
}: {
  filters: SituationFilters
  confiance: ConfianceSituation
}): SituationFilters => ({
  ...filters,
  confiances: toggle({ values: filters.confiances, value: confiance }),
})

export const toggleAlerte = ({
  filters,
  alerte,
}: {
  filters: SituationFilters
  alerte: AlerteIndicateur
}): SituationFilters => ({
  ...filters,
  alertes: toggle({ values: filters.alertes, value: alerte }),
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
