import {
  type CreerNiveauConfianceBody,
  type DerniersNiveauxConfianceIndividusListApiModel,
  derniersNiveauxConfianceIndividusListApiModelSchema,
  type DerniersNiveauxConfianceListApiModel,
  derniersNiveauxConfianceListApiModelSchema,
  type ModifierNiveauConfianceBody,
  type NiveauConfianceApiModel,
  niveauConfianceApiModelSchema,
  type NiveauConfianceListApiModel,
  niveauConfianceListApiModelSchema,
} from '@pilote/kpilote-shared/niveauConfiance'

import { apiClient } from '@/api/client'

// Récupère les niveaux de confiance associés aux commentaires passés (CSV d'ids).
export const fetchNiveauxParCommentaires = async (
  indicateurId: string,
  individuId: string,
  commentaireIds: string[],
): Promise<NiveauConfianceListApiModel> => {
  const json = await apiClient
    .get(`indicateurs/${indicateurId}/individus/${individuId}/niveaux-confiance`, {
      searchParams: { commentaires: commentaireIds.join(',') },
    })
    .json()
  return niveauConfianceListApiModelSchema.parse(json)
}

// Variante collection global — même contrat, route propre.
export const fetchNiveauxParCommentairesCollection = async (
  collectionId: string,
  commentaireIds: string[],
): Promise<NiveauConfianceListApiModel> => {
  const json = await apiClient
    .get(`collections/${collectionId}/niveaux-confiance`, {
      searchParams: { commentaires: commentaireIds.join(',') },
    })
    .json()
  return niveauConfianceListApiModelSchema.parse(json)
}

export const createNiveauConfiance = async (
  body: CreerNiveauConfianceBody,
): Promise<NiveauConfianceApiModel> => {
  const json = await apiClient.post('niveaux-confiance', { json: body }).json()
  return niveauConfianceApiModelSchema.parse(json)
}

export const updateNiveauConfiance = async (
  niveauConfianceId: string,
  body: ModifierNiveauConfianceBody,
): Promise<NiveauConfianceApiModel> => {
  const json = await apiClient.put(`niveaux-confiance/${niveauConfianceId}`, { json: body }).json()
  return niveauConfianceApiModelSchema.parse(json)
}

export const fetchDerniersNiveauxConfiance = async ({
  indicateurs,
  individus,
}: {
  indicateurs: ReadonlyArray<string>
  individus: ReadonlyArray<string> | undefined
}): Promise<DerniersNiveauxConfianceListApiModel> => {
  const json = await apiClient
    .get('derniers-niveaux-confiance', {
      searchParams: { indicateurs: indicateurs.join(','), individus: individus?.join(',') },
    })
    .json()
  return derniersNiveauxConfianceListApiModelSchema.parse(json)
}

export const fetchDerniersNiveauxConfianceForIndicateur = async ({
  indicateurId,
  referentielId,
}: {
  indicateurId: string
  referentielId: string
}): Promise<DerniersNiveauxConfianceIndividusListApiModel> => {
  const json = await apiClient
    .get(`indicateurs/${indicateurId}/derniers-niveaux-confiance`, {
      searchParams: { referentiel: referentielId },
    })
    .json()
  return derniersNiveauxConfianceIndividusListApiModelSchema.parse(json)
}
