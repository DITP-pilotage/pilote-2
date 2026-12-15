import { countBy } from 'es-toolkit'
import { z } from 'zod'

import { indiceConfianceSchema } from './niveauConfiance'
import { idsFilterSchema } from './pagination'
import { indicateurPublicIdSchema } from './publicIds'

export const CONFIANCE_NON_RENSEIGNEE = 'NON_RENSEIGNE'

export const confianceSituationSchema = z
  .enum([...indiceConfianceSchema.options, CONFIANCE_NON_RENSEIGNEE])
  .describe(
    'Dernier indice de confiance publié sur l’individu lu, ou `NON_RENSEIGNE` sans niveau publié.',
  )
export type ConfianceSituation = z.infer<typeof confianceSituationSchema>

export const ALERTES_INDICATEUR = ['EVOLUTION_DEFAVORABLE', 'CIBLE_MANQUANTE'] as const
export const alerteIndicateurSchema = z
  .enum(ALERTES_INDICATEUR)
  .describe(
    'Alerte levée par un indicateur lisible. `EVOLUTION_DEFAVORABLE` : sa dernière valeur ' +
      's’écarte de la précédente dans le sens contraire au sens souhaité (écart lu tel qu’il ' +
      's’affiche, un écart arrondi à zéro est stable). `CIBLE_MANQUANTE` : l’indicateur attend ' +
      'une cible et aucune n’est disponible sur l’individu lu (une cible à zéro est renseignée).',
  )
export type AlerteIndicateur = z.infer<typeof alerteIndicateurSchema>

export const situationFiltersQuerySchema = z.object({
  confiances: idsFilterSchema(
    confianceSituationSchema,
    'OBJECTIF_COMPROMIS,NON_RENSEIGNE',
  ).describe(
    'Confiances retenues (CSV, ex. `OBJECTIF_COMPROMIS,NON_RENSEIGNE`) : un indicateur lisible ' +
      'dont le dernier indice publié sur l’individu lu est l’une d’elles. Avec ce filtre, les ' +
      'indicateurs sans individu lu sont exclus. Vide ou absent : aucun filtre.',
  ),
  alertes: idsFilterSchema(
    alerteIndicateurSchema,
    'EVOLUTION_DEFAVORABLE,CIBLE_MANQUANTE',
  ).describe(
    'Alertes retenues (CSV, ex. `EVOLUTION_DEFAVORABLE,CIBLE_MANQUANTE`) : un indicateur lisible qui lève l’une ' +
      'd’elles. Combiné aux `confiances`, l’indicateur doit remplir les deux conditions. Vide ou ' +
      'absent : aucun filtre.',
  ),
})
export type SituationFiltersQuery = z.infer<typeof situationFiltersQuerySchema>

// Situation d'un indicateur lisible, sur son individu lu : ce que le bloc
// « En un coup d'œil » compte et ce que la liste filtre.
export type IndicateurSituation = {
  indicateur: AlerteIndicateurApiModel
  confiance: ConfianceSituation
  alertes: ReadonlyArray<AlerteIndicateur>
}

export type SituationFilters = {
  confiances: ReadonlyArray<ConfianceSituation>
  alertes: ReadonlyArray<AlerteIndicateur>
}

const countSchema = z.number().int().min(0)

// Nombre d'indicateurs nommés par alerte : de quoi remplir une tuile, le compteur dit
// le total.
export const ALERTE_INDICATEURS_LIMIT = 10

export const alerteIndicateurApiModelSchema = z.object({
  id: indicateurPublicIdSchema,
  nom: z.string().describe('Nom de l’indicateur.'),
})
export type AlerteIndicateurApiModel = z.infer<typeof alerteIndicateurApiModelSchema>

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
      'Indicateurs lisibles par dernier indice de confiance, parmi ceux qui lèvent une alerte ' +
        'sélectionnée (tous sans alerte sélectionnée). La répartition ne tient pas compte des ' +
        'confiances sélectionnées.',
    ),
  alertes: z
    .object({ EVOLUTION_DEFAVORABLE: countSchema, CIBLE_MANQUANTE: countSchema })
    .describe(
      'Indicateurs lisibles qui lèvent chaque alerte, parmi ceux des confiances sélectionnées ' +
        '(tous sans confiance sélectionnée). Chaque compteur ne tient pas compte des alertes ' +
        'sélectionnées.',
    ),
  alerteIndicateurs: z
    .object({
      EVOLUTION_DEFAVORABLE: z.array(alerteIndicateurApiModelSchema),
      CIBLE_MANQUANTE: z.array(alerteIndicateurApiModelSchema),
    })
    .describe(
      `Premiers indicateurs (au plus ${ALERTE_INDICATEURS_LIMIT}, par nom) qui lèvent chaque ` +
        'alerte, avec les mêmes règles que les compteurs d’alerte.',
    ),
})
export type SituationCountsApiModel = z.infer<typeof situationCountsApiModelSchema>

export const hasSituationFilter = (filters: SituationFilters): boolean =>
  filters.confiances.length > 0 || filters.alertes.length > 0

const matchesConfiances = ({
  situation,
  confiances,
}: {
  situation: IndicateurSituation
  confiances: ReadonlyArray<ConfianceSituation>
}): boolean => confiances.length === 0 || confiances.includes(situation.confiance)

const matchesAlertes = ({
  situation,
  alertes,
}: {
  situation: IndicateurSituation
  alertes: ReadonlyArray<AlerteIndicateur>
}): boolean => alertes.length === 0 || alertes.some((alerte) => situation.alertes.includes(alerte))

// Dans une famille de filtres, l'un ou l'autre ; entre les familles, les deux.
export const matchesSituationFilters = ({
  situation,
  filters,
}: {
  situation: IndicateurSituation
  filters: SituationFilters
}): boolean =>
  matchesConfiances({ situation, confiances: filters.confiances }) &&
  matchesAlertes({ situation, alertes: filters.alertes })

// Chaque famille de compteurs suit les filtres de l'autre et ignore les siens :
// sinon, dès le premier clic, les autres compteurs de la famille tomberaient à zéro.
export const countSituations = ({
  situations,
  filters,
}: {
  situations: ReadonlyArray<IndicateurSituation>
  filters: SituationFilters
}): Omit<SituationCountsApiModel, 'scopeTotal'> => {
  const forConfiances = situations.filter((situation) =>
    matchesAlertes({ situation, alertes: filters.alertes }),
  )
  const forAlertes = situations.filter((situation) =>
    matchesConfiances({ situation, confiances: filters.confiances }),
  )
  const countByConfiance = countBy(forConfiances, (situation) => situation.confiance)
  const confianceCountOf = (confiance: ConfianceSituation): number =>
    countByConfiance[confiance] ?? 0
  const raisingOf = (alerte: AlerteIndicateur): IndicateurSituation[] =>
    forAlertes.filter((situation) => situation.alertes.includes(alerte))
  const alerteCountOf = (alerte: AlerteIndicateur): number => raisingOf(alerte).length
  const alerteIndicateursOf = (alerte: AlerteIndicateur): AlerteIndicateurApiModel[] =>
    // En français : « Écoles » se range parmi les E, pas après Z.
    raisingOf(alerte)
      .toSorted((a, b) => a.indicateur.nom.localeCompare(b.indicateur.nom, 'fr'))
      .slice(0, ALERTE_INDICATEURS_LIMIT)
      .map((situation) => situation.indicateur)
  return {
    total: situations.length,
    confiances: {
      OBJECTIF_COMPROMIS: confianceCountOf('OBJECTIF_COMPROMIS'),
      APPUIS_NECESSAIRE: confianceCountOf('APPUIS_NECESSAIRE'),
      OBJECTIF_ATTEIGNABLE: confianceCountOf('OBJECTIF_ATTEIGNABLE'),
      OBJECTIF_SECURISE: confianceCountOf('OBJECTIF_SECURISE'),
      NON_RENSEIGNE: confianceCountOf('NON_RENSEIGNE'),
    },
    alertes: {
      EVOLUTION_DEFAVORABLE: alerteCountOf('EVOLUTION_DEFAVORABLE'),
      CIBLE_MANQUANTE: alerteCountOf('CIBLE_MANQUANTE'),
    },
    alerteIndicateurs: {
      EVOLUTION_DEFAVORABLE: alerteIndicateursOf('EVOLUTION_DEFAVORABLE'),
      CIBLE_MANQUANTE: alerteIndicateursOf('CIBLE_MANQUANTE'),
    },
  }
}
