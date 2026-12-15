import { z } from 'zod'

export const indiceConfianceSchema = z
  .enum(['OBJECTIF_COMPROMIS', 'APPUIS_NECESSAIRE', 'OBJECTIF_ATTEIGNABLE', 'OBJECTIF_SECURISE'])
  .describe('Indice de confiance (état d’avancement vis-à-vis des objectifs).')
export type IndiceConfiance = z.infer<typeof indiceConfianceSchema>
