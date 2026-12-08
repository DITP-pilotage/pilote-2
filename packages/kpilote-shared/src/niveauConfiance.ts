import { z } from 'zod'

import { auteurApiModelSchema } from './auteur'
import { commentaireApiModelSchema } from './commentaire'
import { indicateursCsvSchema, MAX_INDICATEURS_PAR_REQUETE } from './indicateursCsv'
import { createPaginatedApiListSchema } from './pagination'
import {
  indicateurPublicIdSchema,
  individuPublicIdSchema,
  referentielPublicIdSchema,
} from './publicIds'
import { individuLuSchema, individusSelectionnesSchema } from './valeurAvancement'

export const indiceConfianceSchema = z
  .enum(['OBJECTIF_COMPROMIS', 'APPUIS_NECESSAIRE', 'OBJECTIF_ATTEIGNABLE', 'OBJECTIF_SECURISE'])
  .describe('Indice de confiance (état d’avancement vis-à-vis des objectifs).')
export type IndiceConfiance = z.infer<typeof indiceConfianceSchema>

export const niveauConfianceApiModelSchema = z
  .object({
    id: z.string().uuid().describe('Identifiant du niveau de confiance.'),
    indice: indiceConfianceSchema,
    commentaire: commentaireApiModelSchema.describe('Commentaire CONFIANCE qui justifie l’indice.'),
    auteurCreation: auteurApiModelSchema,
    auteurModification: auteurApiModelSchema,
    createdAt: z.string().datetime().describe('Date ISO 8601 de création.'),
    updatedAt: z.string().datetime().describe('Date ISO 8601 de dernière modification.'),
  })
  .describe('Niveau de confiance attaché à un commentaire CONFIANCE.')
export type NiveauConfianceApiModel = z.infer<typeof niveauConfianceApiModelSchema>

export const creerNiveauConfianceBodySchema = z
  .object({
    commentaireId: z.string().uuid().describe('Identifiant du commentaire CONFIANCE déjà créé.'),
    indice: indiceConfianceSchema,
  })
  .describe('Création d’un niveau de confiance.')
export type CreerNiveauConfianceBody = z.infer<typeof creerNiveauConfianceBodySchema>

export const modifierNiveauConfianceBodySchema = z
  .object({
    indice: indiceConfianceSchema,
  })
  .describe('Modification d’un niveau de confiance (indice).')
export type ModifierNiveauConfianceBody = z.infer<typeof modifierNiveauConfianceBodySchema>

// Query batch : récupère les niveaux des commentaires passés (CSV d'UUID).
export const listerNiveauxConfianceQuerySchema = z.object({
  commentaires: z
    .preprocess((val) => {
      if (typeof val !== 'string') return val
      const parts = val
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
      return parts
    }, z.array(z.string().uuid()).default([]))
    .describe(
      'Identifiants des commentaires concernés (CSV, ex. `uuid1,uuid2`). Vide = aucun résultat.',
    ),
})
export type ListerNiveauxConfianceQuery = z.infer<typeof listerNiveauxConfianceQuerySchema>

export const niveauConfianceListApiModelSchema = createPaginatedApiListSchema(
  niveauConfianceApiModelSchema,
)
export type NiveauConfianceListApiModel = z.infer<typeof niveauConfianceListApiModelSchema>

// --- Lecture par lot sur une sélection d'individus --------------------------

export const listDerniersNiveauxConfianceQuerySchema = z.object({
  indicateurs: indicateursCsvSchema.describe(
    `Liste d'identifiants d'indicateurs séparés par une virgule (ex. IND-A,IND-B). 1..${MAX_INDICATEURS_PAR_REQUETE} identifiants.`,
  ),
  individus: individusSelectionnesSchema,
})
export type ListDerniersNiveauxConfianceQuery = z.infer<
  typeof listDerniersNiveauxConfianceQuerySchema
>

export const dernierNiveauConfianceApiModelSchema = z.object({
  indicateur: indicateurPublicIdSchema,
  individu: individuLuSchema,
  indice: indiceConfianceSchema.describe(
    "Indice du dernier commentaire CONFIANCE publié sur l'individu lu.",
  ),
})
export type DernierNiveauConfianceApiModel = z.infer<typeof dernierNiveauConfianceApiModelSchema>

export const derniersNiveauxConfianceListApiModelSchema = z.object({
  items: z
    .array(dernierNiveauConfianceApiModelSchema)
    .describe(
      'Niveau de confiance de chaque indicateur demandé, sur son individu lu. Les indicateurs ' +
        'sans individu lu, non accessibles, ou dont le dernier commentaire CONFIANCE publié ne ' +
        'porte pas de niveau, sont omis.',
    ),
})
export type DerniersNiveauxConfianceListApiModel = z.infer<
  typeof derniersNiveauxConfianceListApiModelSchema
>

// --- Lecture sur les individus d'un référentiel -----------------------------

export const listDerniersNiveauxConfianceForIndicateurQuerySchema = z.object({
  referentiel: referentielPublicIdSchema.describe(
    'Référentiel dont on lit les individus (ex. REF-REG).',
  ),
})
export type ListDerniersNiveauxConfianceForIndicateurQuery = z.infer<
  typeof listDerniersNiveauxConfianceForIndicateurQuerySchema
>

export const dernierNiveauConfianceIndividuApiModelSchema = z.object({
  individu: individuPublicIdSchema,
  indice: indiceConfianceSchema.describe(
    "Indice du dernier commentaire CONFIANCE publié sur l'individu.",
  ),
})
export type DernierNiveauConfianceIndividuApiModel = z.infer<
  typeof dernierNiveauConfianceIndividuApiModelSchema
>

export const derniersNiveauxConfianceIndividusListApiModelSchema = z.object({
  items: z
    .array(dernierNiveauConfianceIndividuApiModelSchema)
    .describe(
      'Niveau de confiance de chaque individu du référentiel. Les individus sans commentaire ' +
        'CONFIANCE publié, ou dont le dernier commentaire CONFIANCE publié ne porte pas de ' +
        'niveau, sont omis.',
    ),
})
export type DerniersNiveauxConfianceIndividusListApiModel = z.infer<
  typeof derniersNiveauxConfianceIndividusListApiModelSchema
>
