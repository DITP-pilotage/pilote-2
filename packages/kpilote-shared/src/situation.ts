import { countBy } from 'es-toolkit'
import { z } from 'zod'

import { indiceConfianceSchema } from './niveauConfiance'

export const CONFIANCE_NON_RENSEIGNEE = 'NON_RENSEIGNE'

export const confianceSituationSchema = z
  .enum([...indiceConfianceSchema.options, CONFIANCE_NON_RENSEIGNEE])
  .describe(
    'Dernier indice de confiance publié sur l’individu lu, ou `NON_RENSEIGNE` sans niveau publié.',
  )
export type ConfianceSituation = z.infer<typeof confianceSituationSchema>

// Situation d'un indicateur lisible, sur son individu lu : ce que le bloc
// « En un coup d'œil » compte et ce que la liste filtre.
export type IndicateurSituation = { confiance: ConfianceSituation }

export type SituationFilters = { confiances: ReadonlyArray<ConfianceSituation> }

export type SituationCounts = {
  total: number
  confiances: Record<ConfianceSituation, number>
}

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
}): SituationCounts => {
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
