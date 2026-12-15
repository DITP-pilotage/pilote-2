import { z } from 'zod'

import { individusCsvSchema } from './individusCsv'
import { createPaginatedApiListSchema, idsFilterSchema, listQuerySchema } from './pagination'
import { individuPublicIdSchema, referentielPublicIdSchema } from './publicIds'

export { individuPublicIdSchema } from './publicIds'

export const individuMetadataSchema = z.record(z.string(), z.string().or(z.number())).nullable()
export type IndividuMetadata = z.infer<typeof individuMetadataSchema>

export const individuApiModelSchema = z.object({
  id: individuPublicIdSchema,
  nom: z.string().describe("Nom lisible de l'individu."),
  referentiel: referentielPublicIdSchema.describe("Référentiel auquel l'individu appartient."),
  parents: z
    .array(individuPublicIdSchema)
    .describe(
      "Public IDs des individus parents (hiérarchie). Vide si l'individu est racine. Plusieurs entrées possibles : un individu peut être rattaché à plusieurs parents (ex. commune appartenant à plusieurs EPCI).",
    ),
  metadata: individuMetadataSchema.describe(
    "Métadonnées libres portées par l'individu (ex. { codeInsee } pour un département). Les widgets s'en servent comme clé de jointure ; le schéma exact est validé côté consommateur.",
  ),
  createdAt: z.string().datetime().describe('Date ISO 8601 de création.'),
  updatedAt: z.string().datetime().describe('Date ISO 8601 de dernière mise à jour.'),
})
export type IndividuApiModel = z.infer<typeof individuApiModelSchema>

export const individuListApiModelSchema = createPaginatedApiListSchema(individuApiModelSchema)
export type IndividuListApiModel = z.infer<typeof individuListApiModelSchema>

export const listIndividusForReferentielQuerySchema = listQuerySchema
export type ListIndividusForReferentielQuery = z.infer<
  typeof listIndividusForReferentielQuerySchema
>

export const listIndividusQuerySchema = listQuerySchema.extend({
  ids: idsFilterSchema(individuPublicIdSchema, 'DEPT-84,REG-11'),
})
export type ListIndividusQuery = z.infer<typeof listIndividusQuerySchema>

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
