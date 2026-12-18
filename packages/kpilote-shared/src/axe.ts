import { z } from 'zod'

import { createPaginatedApiListSchema, listQuerySchema } from './pagination'
import { axePublicIdSchema, modalitePublicIdSchema } from './publicIds'

export { axePublicIdSchema, modalitePublicIdSchema } from './publicIds'

// --- Axe ---------------------------------------------------------------------

export const FONCTIONS_AGREGATION_AXE = ['SUM', 'AVG', 'NONE'] as const
export const fonctionAgregationAxeSchema = z
  .enum(FONCTIONS_AGREGATION_AXE)
  .describe(
    'Fonction d’un axe pour un indicateur : `SUM` (somme), `AVG` (moyenne) ou `NONE` (aucune). `SUM` et `AVG` calculent une modalité parente à partir de ses enfants, à chaque niveau, puis « Tous » à partir du premier niveau : une valeur saisie à ces niveaux est gardée mais n’est pas lue. Avec `NONE`, rien ne se calcule : chaque niveau, « Tous » compris, se saisit.',
  )
export type FonctionAgregationAxe = z.infer<typeof fonctionAgregationAxeSchema>

// Les fonctions qui calculent les niveaux agrégés d'un axe : toutes sauf NONE.
export type FonctionCalculAxe = Exclude<FonctionAgregationAxe, 'NONE'>

export const isFonctionCalculAxe = (
  fonction: FonctionAgregationAxe,
): fonction is FonctionCalculAxe => fonction !== 'NONE'

export const niveauAxeApiModelSchema = z.object({
  ordre: z
    .number()
    .int()
    .positive()
    .describe('Rang du niveau dans l’axe, à partir de 1 (du plus large au plus fin).'),
  nom: z.string().describe('Nom du niveau (ex. Famille, Type).'),
})
export type NiveauAxeApiModel = z.infer<typeof niveauAxeApiModelSchema>

export const axeApiModelSchema = z.object({
  id: axePublicIdSchema,
  nom: z.string().describe('Nom lisible de l’axe (ex. Opérateur, Type de fraude).'),
  description: z.string().nullable().describe('Description optionnelle de l’axe.'),
  niveaux: z
    .array(niveauAxeApiModelSchema)
    .describe('Niveaux de l’axe, triés par ordre. Un axe plat a un seul niveau.'),
  nombreModalites: z
    .number()
    .int()
    .nonnegative()
    .describe('Nombre de modalités de l’axe, tous niveaux confondus.'),
  createdAt: z.string().datetime().describe('Date ISO 8601 de création.'),
  updatedAt: z.string().datetime().describe('Date ISO 8601 de dernière mise à jour.'),
})
export type AxeApiModel = z.infer<typeof axeApiModelSchema>

export const axeListApiModelSchema = createPaginatedApiListSchema(axeApiModelSchema)
export type AxeListApiModel = z.infer<typeof axeListApiModelSchema>

export const listAxesQuerySchema = listQuerySchema
export type ListAxesQuery = z.infer<typeof listAxesQuerySchema>

export const upsertAxeBodySchema = z.object({
  nom: z.string().min(1).describe('Nom lisible de l’axe.'),
  description: z.string().nullable().describe('Description de l’axe (peut être null).'),
  niveaux: z
    .array(z.object({ nom: z.string().min(1).describe('Nom du niveau.') }))
    .min(1)
    .describe(
      'Liste complète des niveaux, du plus large au plus fin. La position donne l’ordre (1, 2…). Raccourcir la liste supprime les derniers niveaux : refusé (409) si l’un d’eux porte des modalités.',
    ),
})
export type UpsertAxeBody = z.infer<typeof upsertAxeBodySchema>

// --- Modalité ----------------------------------------------------------------

// Sélection de modalités dans une lecture de valeurs : publicIds séparés par une
// virgule, au plus un par axe de l'indicateur ; un axe non cité vaut « Tous ».
export const modalitesCsvSchema = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((segment) => segment.trim())
      .filter((segment) => segment.length > 0),
  )
  .pipe(z.array(modalitePublicIdSchema))
  .describe(
    'Modalités qui précisent la lecture, séparées par une virgule (ex. OP-ORANGE ou OP-ORANGE,FR-FISCALE) : au plus une par axe de l’indicateur, modalité parente acceptée. Un axe non cité vaut « Tous » (son total). Absent : « Tous » sur chaque axe.',
  )

export const modaliteApiModelSchema = z.object({
  id: modalitePublicIdSchema,
  nom: z.string().describe('Nom lisible de la modalité (ex. Orange, Fraude à la TVA).'),
  niveau: z.number().int().positive().describe('Ordre du niveau de la modalité dans son axe.'),
  parent: modalitePublicIdSchema
    .nullable()
    .describe('Modalité parente, au niveau précédent du même axe. Null au premier niveau.'),
  createdAt: z.string().datetime().describe('Date ISO 8601 de création.'),
  updatedAt: z.string().datetime().describe('Date ISO 8601 de dernière mise à jour.'),
})
export type ModaliteApiModel = z.infer<typeof modaliteApiModelSchema>

export const modaliteListApiModelSchema = z.object({
  items: z
    .array(modaliteApiModelSchema)
    .describe('Toutes les modalités de l’axe, triées par niveau puis par nom.'),
})
export type ModaliteListApiModel = z.infer<typeof modaliteListApiModelSchema>

export const upsertModaliteBodySchema = z.object({
  nom: z.string().min(1).describe('Nom lisible de la modalité.'),
  parent: modalitePublicIdSchema
    .nullable()
    .describe(
      'Modalité parente, du même axe. Null pour une modalité du premier niveau. Le niveau de la modalité s’en déduit (niveau du parent + 1). Fixé à la création : une modification ne peut pas changer le parent.',
    ),
})
export type UpsertModaliteBody = z.infer<typeof upsertModaliteBodySchema>
