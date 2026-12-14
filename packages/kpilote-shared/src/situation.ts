import { countBy } from 'es-toolkit'
import { z } from 'zod'

import { indiceConfianceSchema } from './indiceConfiance'
import { idsFilterSchema } from './pagination'

export const CONFIANCE_NON_RENSEIGNEE = 'NON_RENSEIGNE'

export const confianceSituationSchema = z
  .enum([...indiceConfianceSchema.options, CONFIANCE_NON_RENSEIGNEE])
  .describe(
    'Dernier indice de confiance publié sur l’individu lu, ou `NON_RENSEIGNE` sans niveau publié.',
  )
export type ConfianceSituation = z.infer<typeof confianceSituationSchema>

export const situationFiltersQuerySchema = z.object({
  confiances: idsFilterSchema(
    confianceSituationSchema,
    'OBJECTIF_COMPROMIS,NON_RENSEIGNE',
  ).describe(
    'Confiances retenues (CSV, ex. `OBJECTIF_COMPROMIS,NON_RENSEIGNE`) : un indicateur lisible ' +
      'dont le dernier indice publié sur l’individu lu est l’une d’elles. Avec ce filtre, les ' +
      'indicateurs sans individu lu sont exclus. Vide ou absent : aucun filtre.',
  ),
})
export type SituationFiltersQuery = z.infer<typeof situationFiltersQuerySchema>

// Situation d'un indicateur lisible, sur son individu lu : ce que le bloc
// « En un coup d'œil » compte et ce que la liste filtre.
export type IndicateurSituation = { confiance: ConfianceSituation }

export type SituationFilters = { confiances: ReadonlyArray<ConfianceSituation> }

const countSchema = z.number().int().min(0)

export const situationCountsApiModelSchema = z.object({
  total: countSchema.describe(
    'Indicateurs lisibles du périmètre (ceux qui ont un individu lu), sans filtre de situation.',
  ),
  scopeTotal: countSchema.describe(
    'Indicateurs du périmètre, lisibles ou non (sans individu lu, donc sans données), sans ' +
      'filtre de situation.',
  ),
  confiances: z
    .object({
      OBJECTIF_COMPROMIS: countSchema,
      APPUIS_NECESSAIRE: countSchema,
      OBJECTIF_ATTEIGNABLE: countSchema,
      OBJECTIF_SECURISE: countSchema,
      NON_RENSEIGNE: countSchema,
    })
    .describe(
      'Indicateurs lisibles par dernier indice de confiance. La répartition ne tient pas compte ' +
        'des confiances sélectionnées.',
    ),
})
export type SituationCountsApiModel = z.infer<typeof situationCountsApiModelSchema>

export const hasSituationFilter = (filters: SituationFilters): boolean =>
  filters.confiances.length > 0

// Plusieurs confiances sélectionnées retiennent l'une ou l'autre.
export const matchesSituationFilters = ({
  situation,
  filters,
}: {
  situation: IndicateurSituation
  filters: SituationFilters
}): boolean => filters.confiances.length === 0 || filters.confiances.includes(situation.confiance)

// La répartition ignore les confiances sélectionnées : sinon, dès le premier
// clic, toutes les autres tomberaient à zéro.
export const countSituations = ({
  situations,
}: {
  situations: ReadonlyArray<IndicateurSituation>
  filters: SituationFilters
}): Omit<SituationCountsApiModel, 'scopeTotal'> => {
  const countByConfiance = countBy(situations, (situation) => situation.confiance)
  const countOf = (confiance: ConfianceSituation): number => countByConfiance[confiance] ?? 0
  return {
    total: situations.length,
    confiances: {
      OBJECTIF_COMPROMIS: countOf('OBJECTIF_COMPROMIS'),
      APPUIS_NECESSAIRE: countOf('APPUIS_NECESSAIRE'),
      OBJECTIF_ATTEIGNABLE: countOf('OBJECTIF_ATTEIGNABLE'),
      OBJECTIF_SECURISE: countOf('OBJECTIF_SECURISE'),
      NON_RENSEIGNE: countOf('NON_RENSEIGNE'),
    },
  }
}
