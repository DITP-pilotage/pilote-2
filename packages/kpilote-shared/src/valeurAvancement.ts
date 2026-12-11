import { z } from 'zod'

import { modalitePublicIdSchema, modalitesCsvSchema } from './axe'
import { dateSchema, dateTruncSchema } from './dates'
import { fonctionAgregationSchema } from './indicateur'
import { indicateursCsvSchema, MAX_INDICATEURS_PAR_REQUETE } from './indicateursCsv'

// Ré-export pour les consommateurs front qui plafonnent leur taille de batch
// sur la même valeur que celle imposée par l'API.
export { MAX_INDICATEURS_PAR_REQUETE } from './indicateursCsv'
import { axePublicIdSchema, indicateurPublicIdSchema } from './publicIds'
import { individuApiModelSchema, individuPublicIdSchema } from './individu'
import { individusCsvSchema, MAX_INDIVIDUS_PAR_REQUETE } from './individusCsv'
import { createPaginatedApiListSchema, pageSizeSchema, paginationCursorSchema } from './pagination'
import { referentielPublicIdSchema } from './referentiel'
import { dateValeurInitialeSchema, valeurInitialeSchema } from './tauxProgression'

export const valeurSchema = z.number().describe('Valeur observée.')

export const valeurDateApiModelSchema = z.object({
  date: dateSchema,
  valeur: valeurSchema,
})
export type ValeurDateApiModel = z.infer<typeof valeurDateApiModelSchema>

// Modalités qui précisent la cellule écrite, en plus de l'individu.
export const modalitesSaisieSchema = z
  .array(modalitePublicIdSchema)
  .describe(
    "Modalités de la cellule (publicIds) : exactement une modalité feuille par axe déclaré sur l'indicateur. " +
      'Sans axe : absent ou vide.',
  )

export const upsertValeurAvancementBodySchema = z.object({
  individu: individuPublicIdSchema,
  modalites: modalitesSaisieSchema.optional(),
  date: dateSchema,
  valeur: valeurSchema,
})
export type UpsertValeurAvancementBody = z.infer<typeof upsertValeurAvancementBodySchema>

export const deleteValeurAvancementBodySchema = z.object({
  individu: individuPublicIdSchema,
  modalites: modalitesSaisieSchema.optional(),
  date: dateSchema,
})
export type DeleteValeurAvancementBody = z.infer<typeof deleteValeurAvancementBodySchema>

export const MAX_VALEURS_PAR_BATCH = 1000

export const upsertValeursAvancementBatchBodySchema = z.object({
  items: z
    .array(upsertValeurAvancementBodySchema)
    .min(1, 'Au moins une entrée est requise')
    .max(MAX_VALEURS_PAR_BATCH, `Au plus ${MAX_VALEURS_PAR_BATCH} entrées par requête`)
    .describe(
      `Entrées à upserter sur l'indicateur (clé unique \`(individu, modalites, date)\`). 1..${MAX_VALEURS_PAR_BATCH} entrées.`,
    ),
})
export type UpsertValeursAvancementBatchBody = z.infer<
  typeof upsertValeursAvancementBatchBodySchema
>

export const upsertValeursAvancementBatchResultApiModelSchema = z.object({
  total: z.number().int().nonnegative().describe('Nombre total d’entrées traitées.'),
  created: z
    .number()
    .int()
    .nonnegative()
    .describe('Nombre d’entrées nouvellement créées dans la base.'),
  updated: z
    .number()
    .int()
    .nonnegative()
    .describe('Nombre d’entrées préexistantes dont la valeur a été remplacée.'),
})
export type UpsertValeursAvancementBatchResultApiModel = z.infer<
  typeof upsertValeursAvancementBatchResultApiModelSchema
>

export const batchInvalidIssueApiModelSchema = z.object({
  path: z
    .string()
    .describe(
      "Chemin Zod relatif à l'item (ex. `valeur`, `individu`). Vide si l'erreur porte sur l'item entier.",
    ),
  message: z.string().describe('Message Zod en français.'),
})
export type BatchInvalidIssueApiModel = z.infer<typeof batchInvalidIssueApiModelSchema>

const errorIndicesSchema = z.array(z.number().int().nonnegative()).min(1)

export const batchInvalidErrorEntryApiModelSchema = z.discriminatedUnion('code', [
  z.object({
    code: z.literal('INVALID_ITEM'),
    indices: z
      .array(z.number().int().nonnegative())
      .min(1)
      .describe("Index (toujours 1 élément pour INVALID_ITEM) de l'item invalide dans `items`."),
    issues: z
      .array(batchInvalidIssueApiModelSchema)
      .min(1)
      .describe("Liste des problèmes Zod détectés sur l'item."),
  }),
  z.object({
    code: z.literal('INDIVIDU_INCONNU'),
    indices: z
      .array(z.number().int().nonnegative())
      .min(1)
      .describe(
        'Tous les index où cet individu apparaît (l’individu est inconnu ou non lié à l’indicateur).',
      ),
    individu: individuPublicIdSchema,
  }),
  z.object({
    code: z.literal('DUPLICATE_KEY'),
    indices: z
      .array(z.number().int().nonnegative())
      .min(2)
      .describe('Les index où la cellule `(individu, modalites, date)` apparaît (au moins 2).'),
    individu: individuPublicIdSchema,
    modalites: z
      .array(modalitePublicIdSchema)
      .optional()
      .describe('Modalités de la cellule en doublon, dans l’ordre des axes. Absent sans axe.'),
    date: dateSchema,
  }),
  z.object({
    code: z.literal('MODALITE_INCONNUE'),
    indices: errorIndicesSchema.describe('Tous les index où cette modalité apparaît.'),
    modalite: modalitePublicIdSchema,
  }),
  z.object({
    code: z.literal('AXE_NON_DECLARE'),
    indices: errorIndicesSchema.describe('Tous les index où cette modalité apparaît.'),
    modalite: modalitePublicIdSchema.describe('Modalité d’un axe que l’indicateur ne déclare pas.'),
  }),
  z.object({
    code: z.literal('MODALITES_MEME_AXE'),
    indices: errorIndicesSchema.describe(
      'Les index des entrées qui citent plusieurs modalités de cet axe.',
    ),
    axe: axePublicIdSchema,
  }),
  z.object({
    code: z.literal('MODALITE_MANQUANTE'),
    indices: errorIndicesSchema.describe('Les index des entrées sans modalité pour cet axe.'),
    axe: axePublicIdSchema,
  }),
  z.object({
    code: z.literal('MODALITE_NON_FEUILLE'),
    indices: errorIndicesSchema.describe('Tous les index où cette modalité apparaît.'),
    modalite: modalitePublicIdSchema.describe(
      'Modalité qui a des enfants : sa valeur se calcule, elle ne se saisit pas.',
    ),
  }),
])
export type BatchInvalidErrorEntryApiModel = z.infer<typeof batchInvalidErrorEntryApiModelSchema>

export const batchInvalidErrorDetailsApiModelSchema = z.object({
  errors: z
    .array(batchInvalidErrorEntryApiModelSchema)
    .min(1)
    .describe(
      'Liste exhaustive des erreurs détectées. Toutes les erreurs sont remontées en une fois ' +
        '(pas de plafond). Aucune valeur n’a été appliquée.',
    ),
})
export type BatchInvalidErrorDetailsApiModel = z.infer<
  typeof batchInvalidErrorDetailsApiModelSchema
>

export const listValeursForIndicateurQuerySchema = z
  .object({
    individus: individusCsvSchema.describe(
      `Liste d'identifiants d'individus séparés par une virgule (ex. DEPT-84,DEPT-13). 1..${MAX_INDIVIDUS_PAR_REQUETE} identifiants.`,
    ),
    dateDebut: dateSchema
      .optional()
      .describe(
        'Date ISO YYYY-MM-DD inclusive (filtre les points dont la date de bucket est >= dateDebut).',
      ),
    dateFin: dateSchema
      .optional()
      .describe(
        'Date ISO YYYY-MM-DD inclusive (filtre les points dont la date de bucket est <= dateFin).',
      ),
    dateTrunc: dateTruncSchema
      .optional()
      .describe(
        'Granularité de troncature des dates des points. Par défaut `month` (limite la taille ' +
          'de réponse en regroupant les saisies du même mois). Voir `DateTrunc` pour la ' +
          "sémantique des unités. S'applique aux séries saisies comme aux séries dérivées.",
      ),
    modalites: modalitesCsvSchema.optional(),
  })
  .refine((value) => !value.dateDebut || !value.dateFin || value.dateDebut <= value.dateFin, {
    message: 'dateDebut doit être <= dateFin',
    path: ['dateDebut'],
  })
export type ListValeursForIndicateurQuery = z.infer<typeof listValeursForIndicateurQuerySchema>

const MAX_REFERENTIELS_PAR_REQUETE = 100

const referentielsCsvSchema = z
  .string()
  .min(1, 'Au moins un identifiant de référentiel est requis')
  .transform((value) =>
    value
      .split(',')
      .map((segment) => segment.trim())
      .filter((segment) => segment.length > 0),
  )
  .pipe(
    z
      .array(referentielPublicIdSchema)
      .min(1)
      .max(
        MAX_REFERENTIELS_PAR_REQUETE,
        `Au plus ${MAX_REFERENTIELS_PAR_REQUETE} référentiels par requête`,
      ),
  )

// Distinct de `contributionApiModelSchema` (utilisé pour le drill-down d'un
// point dérivé, plus bas) : ici on liste les individus d'un référentiel ayant
// **au moins une valeur** connue pour l'indicateur, donc `valeur` et `date`
// sont non-nullables et `source` n'inclut pas `manquante`. Les deux schemas
// se ressemblent mais leurs garanties API divergent — ne pas mutualiser sans
// relâcher le typage côté client.
export const valeursRemarquablesContributionApiModelSchema = z.object({
  individu: individuPublicIdSchema,
  valeur: z.number().describe('Dernière valeur connue de cet individu.'),
  date: z
    .string()
    .describe(
      'Date du bucket de la dernière valeur connue (post-troncature mensuelle), ' +
        "alignée sur l'unité de regroupement utilisée pour les indicateurs dérivés.",
    ),
  source: z
    .enum(['saisie', 'derivee'])
    .describe(
      "`saisie` : la valeur provient d'une saisie directe sur cet individu. " +
        '`derivee` : la valeur est reconstruite par agrégation hiérarchique des descendants.',
    ),
})
export type ValeursRemarquablesContributionApiModel = z.infer<
  typeof valeursRemarquablesContributionApiModelSchema
>

export const valeursRemarquablesReferentielApiModelSchema = z.object({
  referentiel: referentielPublicIdSchema,
  min: z
    .number()
    .nullable()
    .describe(
      'Plus petite valeur la plus récente parmi les individus du référentiel ayant au moins une valeur ' +
        "pour l'indicateur. null si aucun individu n'a de valeur.",
    ),
  max: z
    .number()
    .nullable()
    .describe(
      'Plus grande valeur la plus récente parmi les individus du référentiel ayant au moins une valeur ' +
        "pour l'indicateur. null si aucun individu n'a de valeur.",
    ),
  mediane: z
    .number()
    .nullable()
    .describe(
      'Médiane des valeurs les plus récentes des individus du référentiel ayant au moins une valeur ' +
        "pour l'indicateur. Moyenne des deux valeurs centrales si le nombre d'individus est pair. " +
        "null si aucun individu n'a de valeur.",
    ),
  contributions: z
    .array(valeursRemarquablesContributionApiModelSchema)
    .describe(
      'Dernière valeur connue de chaque individu du référentiel ayant au moins une valeur ' +
        "pour l'indicateur (triée par publicId d'individu, asc). Permet au client de reconstruire " +
        'min/max/médiane ou de faire son propre top-N / drill-down. Les individus sans aucune valeur ' +
        'ne figurent pas.',
    ),
})
export type ValeursRemarquablesReferentielApiModel = z.infer<
  typeof valeursRemarquablesReferentielApiModelSchema
>

export const valeursRemarquablesListApiModelSchema = z.object({
  items: z
    .array(valeursRemarquablesReferentielApiModelSchema)
    .describe('Valeurs remarquables agrégées pour chaque référentiel demandé existant.'),
})
export type ValeursRemarquablesListApiModel = z.infer<typeof valeursRemarquablesListApiModelSchema>

export const listValeursRemarquablesForIndicateurQuerySchema = z.object({
  referentiels: referentielsCsvSchema.describe(
    `Liste d'identifiants de référentiels séparés par une virgule (ex. REF-DEPT,REF-REG). 1..${MAX_REFERENTIELS_PAR_REQUETE} identifiants.`,
  ),
  dateTrunc: dateTruncSchema
    .optional()
    .describe(
      'Granularité de troncature des dates des points. Par défaut `month`. Détermine le ' +
        "bucket retenu comme « dernière valeur » de chaque individu. S'applique aux séries " +
        'saisies comme aux séries dérivées.',
    ),
  modalites: modalitesCsvSchema.optional(),
})
export type ListValeursRemarquablesForIndicateurQuery = z.infer<
  typeof listValeursRemarquablesForIndicateurQuerySchema
>

export const syntheseIndividuApiModelSchema = z.object({
  individu: individuPublicIdSchema,
  variation: z
    .number()
    .nullable()
    .describe(
      'Variation absolue entre la valeur la plus récente et la précédente (par date de la valeur). ' +
        "null si l'individu a moins de deux valeurs (aucune valeur précédente à comparer).",
    ),
  ecartMediane: z
    .number()
    .nullable()
    .describe(
      "Écart entre la valeur la plus récente de l'individu et la médiane des valeurs les plus récentes " +
        "des individus de son référentiel ayant au moins une valeur pour l'indicateur. " +
        "null si l'individu n'a aucune valeur ou si la médiane n'est pas calculable.",
    ),
})
export type SyntheseIndividuApiModel = z.infer<typeof syntheseIndividuApiModelSchema>

export const syntheseIndividusListApiModelSchema = z.object({
  items: z
    .array(syntheseIndividuApiModelSchema)
    .describe('Synthèse pour chaque individu demandé ayant été trouvé.'),
})
export type SyntheseIndividusListApiModel = z.infer<typeof syntheseIndividusListApiModelSchema>

export const listSyntheseIndividusQuerySchema = z.object({
  individus: individusCsvSchema.describe(
    `Liste d'identifiants d'individus séparés par une virgule (ex. DEPT-84,DEPT-13). 1..${MAX_INDIVIDUS_PAR_REQUETE} identifiants.`,
  ),
  dateTrunc: dateTruncSchema
    .optional()
    .describe(
      'Granularité de troncature des dates des points. Par défaut `month`. Détermine les ' +
        'buckets retenus comme « dernière » et « précédente » valeur pour le calcul de la ' +
        "variation. S'applique aux séries saisies comme aux séries dérivées.",
    ),
  modalites: modalitesCsvSchema.optional(),
})
export type ListSyntheseIndividusQuery = z.infer<typeof listSyntheseIndividusQuerySchema>

export const individuAvecValeursApiModelSchema = z.object({
  individu: individuApiModelSchema,
  derniereValeur: valeurDateApiModelSchema.describe(
    "Valeur la plus récente pour cet individu sur l'indicateur.",
  ),
  nombreValeurs: z
    .number()
    .int()
    .nonnegative()
    .describe("Nombre total de valeurs pour cet individu sur l'indicateur."),
})
export type IndividuAvecValeursApiModel = z.infer<typeof individuAvecValeursApiModelSchema>

export const individusWithValeursListApiModelSchema = createPaginatedApiListSchema(
  individuAvecValeursApiModelSchema,
)
export type IndividusWithValeursListApiModel = z.infer<
  typeof individusWithValeursListApiModelSchema
>

export const listIndividusWithValeursQuerySchema = z.object({
  referentiel: referentielPublicIdSchema
    .optional()
    .describe('Filtre sur la population du référentiel donné.'),
  cursor: paginationCursorSchema.optional(),
  pageSize: pageSizeSchema,
})
export type ListIndividusWithValeursQuery = z.infer<typeof listIndividusWithValeursQuerySchema>

export const contributionSourceSchema = z
  .enum(['saisie', 'derivee', 'manquante'])
  .describe(
    'Origine de la valeur portée par un enfant direct à la date du point dérivé : `saisie` ' +
      "(l'enfant est une feuille, valeur saisie connue ≤ date du bucket), `derivee` (l'enfant " +
      'est lui-même agrégé, valeur dérivée connue ≤ date du bucket), `manquante` (aucune ' +
      'valeur connue pour cet enfant ≤ date du bucket).',
  )
export type ContributionSource = z.infer<typeof contributionSourceSchema>

export const contributionApiModelSchema = z.object({
  individu: individuPublicIdSchema,
  valeur: z
    .number()
    .nullable()
    .describe(
      'Dernière valeur connue pour cet enfant ≤ date du bucket (carry-forward). null si ' +
        '`source` vaut `manquante`.',
    ),
  date: dateSchema
    .nullable()
    .describe(
      'Date associée à la valeur retenue, à des fins de debug et drill-down. Pour `saisie` : ' +
        "date d'origine pré-troncature de la saisie feuille. Pour `derivee` : date du bucket du " +
        'point dérivé enfant le plus récent ≤ date du bucket courant (déjà tronquée). null si ' +
        '`manquante`.',
    ),
  source: contributionSourceSchema,
  modalites: z
    .array(modalitePublicIdSchema)
    .optional()
    .describe(
      'Indicateur à axes : modalités de cette contribution (ex. [OP-ORANGE] quand « Tous » se calcule à partir des opérateurs). Absent pour un indicateur sans axe.',
    ),
})
export type ContributionApiModel = z.infer<typeof contributionApiModelSchema>

export const couvertureApiModelSchema = z.object({
  nbEnfantsAvecValeur: z
    .number()
    .int()
    .nonnegative()
    .describe(
      'Nombre d’enfants directs ayant une valeur connue au point courant ' +
        '(source ∈ {saisie, derivee}). Évolue dans le temps.',
    ),
  nbEnfantsTotal: z
    .number()
    .int()
    .nonnegative()
    .describe('Nombre total d’enfants directs du parent.'),
})
export type CouvertureApiModel = z.infer<typeof couvertureApiModelSchema>

export const valeurSaisieApiModelSchema = z.object({
  indicateur: indicateurPublicIdSchema,
  individu: individuPublicIdSchema,
  modalites: z
    .array(modalitePublicIdSchema)
    .optional()
    .describe('Modalités de la cellule, dans l’ordre des axes de l’indicateur. Absent sans axe.'),
  date: dateSchema.describe(
    "Date du point. Égale à la date de la saisie d'origine si `dateTrunc=day`, sinon date du " +
      'bucket post-troncature (la valeur retenue dans le bucket est la plus récente).',
  ),
  valeur: valeurSchema,
  type: z.literal('saisie'),
})
export type ValeurSaisieApiModel = z.infer<typeof valeurSaisieApiModelSchema>

export const valeurDeriveeApiModelSchema = z.object({
  indicateur: indicateurPublicIdSchema,
  individu: individuPublicIdSchema,
  date: dateSchema.describe(
    'Date du bucket post-troncature pour lequel le point dérivé est calculé.',
  ),
  valeur: valeurSchema.describe(
    "Résultat de l'agrégation appliquée aux contributions non manquantes à cette date.",
  ),
  type: z.literal('derivee'),
  fonctionAgregation: fonctionAgregationSchema.describe(
    "Fonction d'agrégation appliquée pour ce couple (indicateur, référentiel de l'individu).",
  ),
  contributions: z
    .array(contributionApiModelSchema)
    .describe(
      'Une entrée par enfant direct du parent, triée par publicId. Pour chaque enfant on porte ' +
        "sa dernière valeur connue ≤ date du bucket (carry-forward) et la date d'origine de cette " +
        'valeur. Permet le drill-down et l’audit.',
    ),
  couverture: couvertureApiModelSchema,
})
export type ValeurDeriveeApiModel = z.infer<typeof valeurDeriveeApiModelSchema>

export const valeurAvancementApiModelSchema = z.discriminatedUnion('type', [
  valeurSaisieApiModelSchema,
  valeurDeriveeApiModelSchema,
])
export type ValeurAvancementApiModel = z.infer<typeof valeurAvancementApiModelSchema>

// Sans les contributions : une lecture de tout le cube les répéterait sur chaque point dérivé.
export const valeurDeriveeSummaryApiModelSchema = valeurDeriveeApiModelSchema
  .omit({ contributions: true })
  .describe(
    'Point dérivé sans ses contributions. Pour les lire : `GET /indicateurs/{id}/valeurs` avec ' +
      'les `modalites` de la combinaison.',
  )
export type ValeurDeriveeSummaryApiModel = z.infer<typeof valeurDeriveeSummaryApiModelSchema>

export const valeurAvancementSummaryApiModelSchema = z.discriminatedUnion('type', [
  valeurSaisieApiModelSchema,
  valeurDeriveeSummaryApiModelSchema,
])
export type ValeurAvancementSummaryApiModel = z.infer<typeof valeurAvancementSummaryApiModelSchema>

export const valeurAvancementListApiModelSchema = z.object({
  items: z
    .array(valeurAvancementApiModelSchema)
    .describe(
      'Points pour les individus demandés sur la plage de dates. Chaque point porte ' +
        "`type: 'saisie' | 'derivee'` (discriminé). Pour les individus agrégés " +
        '(`fonctionAgregation` ≠ `NONE` sur leur référentiel pour cet indicateur), les points ' +
        "sont calculés par combineLatest permissif sur les enfants directs : on émet dès qu'au " +
        'moins un enfant a une valeur connue au bucket courant. Pour les feuilles (ou ' +
        'indicateurs non agrégés), les points reflètent les saisies tronquées selon `dateTrunc`. ' +
        'Triés par individu puis par date croissante.',
    ),
})
export type ValeurAvancementListApiModel = z.infer<typeof valeurAvancementListApiModelSchema>

// --- Lectures par lot sur une sélection d'individus -------------------------

export const individusSelectionnesSchema = individusCsvSchema
  .optional()
  .describe(
    'Individus sélectionnés, séparés par une virgule (ex. DEPT-84,BV-05). Chaque indicateur est lu ' +
      'sur le premier individu sélectionné dont le référentiel lui est lié ; sans individu lié, ' +
      "l'indicateur est omis. Sans ce paramètre, chaque indicateur est lu sur son individu racine : " +
      "l'individu de ses référentiels liés qui n'a pas de parent dans ces référentiels (le premier " +
      "par nom s'il y en a plusieurs).",
  )

export const individuLuSchema = individuPublicIdSchema.describe(
  "Individu sur lequel l'indicateur est lu : l'individu sélectionné qui lui est lié, ou son " +
    'individu racine sans sélection.',
)

export const listDernieresValeursQuerySchema = z.object({
  indicateurs: indicateursCsvSchema.describe(
    `Liste d'identifiants d'indicateurs séparés par une virgule (ex. IND-A,IND-B). 1..${MAX_INDICATEURS_PAR_REQUETE} identifiants.`,
  ),
  individus: individusSelectionnesSchema,
})
export type ListDernieresValeursQuery = z.infer<typeof listDernieresValeursQuerySchema>

export const derniereValeurApiModelSchema = z.object({
  indicateur: indicateurPublicIdSchema,
  individu: individuLuSchema,
  valeur: valeurSchema.describe("Dernière valeur connue de l'individu pour cet indicateur."),
  date: dateSchema.describe(
    'Date du bucket de la dernière valeur connue (post-troncature mensuelle).',
  ),
  type: z
    .enum(['saisie', 'derivee'])
    .describe(
      "`saisie` : la valeur provient d'une saisie directe sur cet individu. " +
        '`derivee` : la valeur est reconstruite par agrégation hiérarchique des descendants.',
    ),
  precedente: valeurDateApiModelSchema
    .nullable()
    .describe(
      'Valeur du bucket mensuel qui précède la dernière valeur connue, sur le même individu. ' +
        "null si l'individu n'a qu'une valeur.",
    ),
  variation: z
    .number()
    .nullable()
    .describe(
      'Variation absolue entre la dernière valeur et la précédente. ' +
        "null si l'individu n'a qu'une valeur (aucune valeur précédente à comparer).",
    ),
})
export type DerniereValeurApiModel = z.infer<typeof derniereValeurApiModelSchema>

export const dernieresValeursListApiModelSchema = z.object({
  items: z
    .array(derniereValeurApiModelSchema)
    .describe(
      'Dernière valeur connue de chaque indicateur demandé, sur son individu lu. Les indicateurs ' +
        'sans individu lu, sans valeur connue ou non accessibles sont omis de la réponse.',
    ),
})
export type DernieresValeursListApiModel = z.infer<typeof dernieresValeursListApiModelSchema>

export const listDerniersTauxProgressionQuerySchema = z.object({
  indicateurs: indicateursCsvSchema.describe(
    `Liste d'identifiants d'indicateurs séparés par une virgule (ex. IND-A,IND-B). 1..${MAX_INDICATEURS_PAR_REQUETE} identifiants.`,
  ),
  individus: individusSelectionnesSchema,
})
export type ListDerniersTauxProgressionQuery = z.infer<
  typeof listDerniersTauxProgressionQuerySchema
>

export const dernierTauxProgressionApiModelSchema = z.object({
  indicateur: indicateurPublicIdSchema,
  individu: individuLuSchema,
  tauxProgression: z
    .number()
    .nullable()
    .describe(
      "Taux de progression vers l'objectif courant (0–100), null si l'individu n'a aucune " +
        'valeur. Indicateur à la hausse : null si la valeur cible est zéro. Indicateur à la ' +
        'baisse (sensSouhaite = BAISSE) : chemin parcouru de la valeur initiale vers la cible, ' +
        'null si la cible est supérieure ou égale à la valeur initiale.',
    ),
  valeurCible: z
    .number()
    .describe("Valeur cible de l'objectif courant pour cet indicateur × individu."),
  dateCible: dateSchema.describe(
    "Date cible de l'objectif courant (YYYY-MM-DD) pour cet indicateur × individu.",
  ),
  valeurInitiale: valeurInitialeSchema,
  dateValeurInitiale: dateValeurInitialeSchema,
})
export type DernierTauxProgressionApiModel = z.infer<typeof dernierTauxProgressionApiModelSchema>

export const derniersTauxProgressionListApiModelSchema = z.object({
  items: z
    .array(dernierTauxProgressionApiModelSchema)
    .describe(
      'Taux de progression de chaque indicateur demandé, sur son individu lu. Les indicateurs sans ' +
        'individu lu ou sans objectif sont omis. Un individu qui a un objectif mais aucune valeur est ' +
        "inclus avec tauxProgression: null et l'objectif applicable à la date du jour. Les " +
        'indicateurs dont le taux ne se calcule pas (à la hausse, valeurCible à zéro ; à la baisse, ' +
        'valeurCible supérieure ou égale à la valeur initiale) sont inclus avec tauxProgression: null.',
    ),
})
export type DerniersTauxProgressionListApiModel = z.infer<
  typeof derniersTauxProgressionListApiModelSchema
>

// Plafond des combinaisons lues en une fois : au-delà, le produit des modalités des axes
// devient coûteux à calculer et illisible à afficher.
export const MAX_COMBINAISONS_PAR_LECTURE = 2000

export const listValeursByCombinaisonQuerySchema = z.object({
  individu: individuPublicIdSchema.describe('Individu dont on lit les combinaisons.'),
  dateTrunc: dateTruncSchema
    .optional()
    .describe('Granularité de troncature des dates des points. Par défaut `month`.'),
})
export type ListValeursByCombinaisonQuery = z.infer<typeof listValeursByCombinaisonQuerySchema>

export const valeursCombinaisonApiModelSchema = z.object({
  modalites: z
    .array(modalitePublicIdSchema)
    .describe(
      'Modalités fixées de la combinaison (feuilles ou parentes), dans l’ordre des axes. Un axe ' +
        'non cité vaut « Tous » ; vide : « Tous » sur chaque axe.',
    ),
  valeurs: z
    .array(valeurAvancementSummaryApiModelSchema)
    .describe(
      'Série de la combinaison, triée par date : mêmes points que `GET /indicateurs/{id}/valeurs` ' +
        'avec ces `modalites`, sans les contributions des points dérivés.',
    ),
})
export type ValeursCombinaisonApiModel = z.infer<typeof valeursCombinaisonApiModelSchema>

export const valeursByCombinaisonListApiModelSchema = z.object({
  items: z
    .array(valeursCombinaisonApiModelSchema)
    .describe(
      'Une entrée par combinaison qui a au moins un point. Une combinaison absente n’a aucune ' +
        'valeur pour l’individu (jamais saisie, ni calculable).',
    ),
})
export type ValeursByCombinaisonListApiModel = z.infer<
  typeof valeursByCombinaisonListApiModelSchema
>

export const listValeursByIndividuQuerySchema = z.object({
  individus: individusCsvSchema.describe(
    `Individus dont on lit la série, séparés par une virgule. 1..${MAX_INDIVIDUS_PAR_REQUETE} identifiants.`,
  ),
  modalites: modalitesCsvSchema.optional(),
  dateTrunc: dateTruncSchema
    .optional()
    .describe('Granularité de troncature des dates des points. Par défaut `month`.'),
})
export type ListValeursByIndividuQuery = z.infer<typeof listValeursByIndividuQuerySchema>

export const valeursIndividuApiModelSchema = z.object({
  individu: individuPublicIdSchema.describe('Individu de la série.'),
  valeurs: z
    .array(valeurAvancementSummaryApiModelSchema)
    .describe(
      'Série de l’individu sur la combinaison demandée, triée par date : mêmes points que ' +
        '`GET /indicateurs/{id}/valeurs`, sans les contributions des points dérivés.',
    ),
})
export type ValeursIndividuApiModel = z.infer<typeof valeursIndividuApiModelSchema>

export const valeursByIndividuListApiModelSchema = z.object({
  items: z
    .array(valeursIndividuApiModelSchema)
    .describe(
      'Une entrée par individu qui a au moins un point, dans l’ordre demandé. Un individu absent ' +
        'n’a aucune valeur sur cette combinaison, ou est inconnu.',
    ),
})
export type ValeursByIndividuListApiModel = z.infer<typeof valeursByIndividuListApiModelSchema>
