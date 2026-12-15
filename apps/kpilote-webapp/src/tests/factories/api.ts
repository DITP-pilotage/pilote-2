import {
  type IndicateurApiModel,
  indicateurApiModelSchema,
} from '@pilote/kpilote-shared/indicateur'
import {
  type CommentaireApiModel,
  commentaireApiModelSchema,
} from '@pilote/kpilote-shared/commentaire'
import { type IndividuApiModel, individuApiModelSchema } from '@pilote/kpilote-shared/individu'
import { type MeApiModel, meApiModelSchema } from '@pilote/kpilote-shared/me'
import { type SituationCountsApiModel } from '@pilote/kpilote-shared/situation'
import {
  type MePermissionsApiModel,
  mePermissionsApiModelSchema,
} from '@pilote/kpilote-shared/mePermissions'
import {
  type ReferentielApiModel,
  referentielApiModelSchema,
} from '@pilote/kpilote-shared/referentiel'

export const buildMe = (override: Partial<MeApiModel> = {}): MeApiModel =>
  meApiModelSchema.parse({
    userId: 'sub-test',
    prenom: 'Admin',
    nom: 'DITP',
    ...override,
  })

export const buildMePermissions = (
  override: Partial<MePermissionsApiModel> = {},
): MePermissionsApiModel =>
  mePermissionsApiModelSchema.parse({
    collections: [],
    indicateurs: [],
    ...override,
  })

export const buildIndicateur = (override: Partial<IndicateurApiModel> = {}): IndicateurApiModel =>
  indicateurApiModelSchema.parse({
    id: 1,
    nom: 'Indicateur test',
    visibilite: 'PRIVE',
    valeur: 0,
    unite: '%',
    statut: 'actif',
    description: 'Description test',
    referentielIds: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...override,
  })

export const buildIndicateursList = (items: IndicateurApiModel[] = []) => ({
  items,
  pagination: { cursor: null, hasMore: false },
  total: items.length,
})

export const buildSituationCounts = (
  override: Partial<SituationCountsApiModel> = {},
): SituationCountsApiModel => ({
  total: 0,
  scopeTotal: 0,
  confiances: {
    OBJECTIF_COMPROMIS: 0,
    APPUIS_NECESSAIRE: 0,
    OBJECTIF_ATTEIGNABLE: 0,
    OBJECTIF_SECURISE: 0,
    NON_RENSEIGNE: 0,
  },
  alertes: { EVOLUTION_DEFAVORABLE: 0, CIBLE_MANQUANTE: 0 },
  alerteIndicateurs: { EVOLUTION_DEFAVORABLE: [], CIBLE_MANQUANTE: [] },
  ...override,
})

export const buildReferentiel = (
  override: Partial<ReferentielApiModel> = {},
): ReferentielApiModel =>
  referentielApiModelSchema.parse({
    id: 'REF-NAT',
    nom: 'National',
    description: null,
    nombreIndividus: 0,
    widgets: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...override,
  })

export const buildReferentielsList = (items: ReferentielApiModel[] = []) => ({
  items,
  pagination: { cursor: null, hasMore: false },
  total: items.length,
})

export const buildIndividu = (override: Partial<IndividuApiModel> = {}): IndividuApiModel =>
  individuApiModelSchema.parse({
    id: 'REG-53',
    nom: 'Bretagne',
    referentiel: 'REF-REG',
    parents: [],
    metadata: {},
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...override,
  })

export const buildCommentaire = (
  override: Partial<CommentaireApiModel> = {},
): CommentaireApiModel => {
  const auteur = {
    type: 'utilisateur',
    id: '0192d4a0-0000-7000-8000-000000000001',
    email: 'referent@example.com',
  } as const
  return commentaireApiModelSchema.parse({
    id: '0192d4a0-0000-7000-8000-000000000101',
    type: 'DEFAUT',
    individuId: 'REG-53',
    contenu: '<p>Commentaire</p>',
    statut: 'PUBLIE',
    auteurCreation: auteur,
    auteurModification: auteur,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...override,
  })
}
