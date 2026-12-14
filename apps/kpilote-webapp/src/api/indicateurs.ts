import {
  type CountIndicateurSituationsQuery,
  type IndicateurApiModel,
  indicateurApiModelSchema,
  type IndicateurListApiModel,
  indicateurListApiModelSchema,
  type ListIndicateursQuery,
} from '@pilote/kpilote-shared/indicateur'
import {
  type SituationCountsApiModel,
  situationCountsApiModelSchema,
} from '@pilote/kpilote-shared/situation'
import {
  type ListTauxProgressionQuery,
  type TauxProgressionListApiModel,
  tauxProgressionListApiModelSchema,
} from '@pilote/kpilote-shared/tauxProgression'
import {
  type DernieresValeursListApiModel,
  dernieresValeursListApiModelSchema,
  type DerniersTauxProgressionListApiModel,
  derniersTauxProgressionListApiModelSchema,
  type IndividusWithValeursListApiModel,
  individusWithValeursListApiModelSchema,
  type ListIndividusWithValeursQuery,
  type ListSyntheseIndividusQuery,
  type ListValeursByCombinaisonQuery,
  type ListValeursByIndividuQuery,
  type ListValeursForIndicateurQuery,
  type ListValeursRemarquablesForIndicateurQuery,
  type SyntheseIndividusListApiModel,
  syntheseIndividusListApiModelSchema,
  type ValeurAvancementListApiModel,
  valeurAvancementListApiModelSchema,
  type ValeursByCombinaisonListApiModel,
  valeursByCombinaisonListApiModelSchema,
  type ValeursByIndividuListApiModel,
  valeursByIndividuListApiModelSchema,
  type ValeursRemarquablesListApiModel,
  valeursRemarquablesListApiModelSchema,
} from '@pilote/kpilote-shared/valeurAvancement'

import { apiClient } from '@/api/client'

// ky filters out `undefined` values from object-form searchParams (see
// Ky.#normalizeSearchParams). Les filtres de liste (`ids`, `individus`,
// `confiances`) sont CSV côté API : on les sérialise explicitement, sinon ky les
// rendrait en multi-value `?ids=a&ids=b`.
const toIndicateursSearchParams = ({
  ids,
  individus,
  confiances,
  ...rest
}: ListIndicateursQuery) => ({
  ...rest,
  ...(ids && ids.length > 0 ? { ids: ids.join(',') } : {}),
  ...(individus && individus.length > 0 ? { individus: individus.join(',') } : {}),
  ...(confiances && confiances.length > 0 ? { confiances: confiances.join(',') } : {}),
})

export const fetchIndicateurs = async (
  params: ListIndicateursQuery,
): Promise<IndicateurListApiModel> => {
  const json = await apiClient
    .get('indicateurs', { searchParams: toIndicateursSearchParams(params) })
    .json()
  return indicateurListApiModelSchema.parse(json)
}

export const fetchIndicateurSituationCounts = async (
  params: CountIndicateurSituationsQuery,
): Promise<SituationCountsApiModel> => {
  const json = await apiClient
    .get('compteurs-indicateurs', { searchParams: toIndicateursSearchParams(params) })
    .json()
  return situationCountsApiModelSchema.parse(json)
}

export const pinIndicateur = async (indicateurId: string): Promise<void> => {
  await apiClient.put(`indicateurs/${indicateurId}/epingle`)
}

export const unpinIndicateur = async (indicateurId: string): Promise<void> => {
  await apiClient.delete(`indicateurs/${indicateurId}/epingle`)
}

export const fetchIndicateurById = async (id: string): Promise<IndicateurApiModel> => {
  const json = await apiClient.get(`indicateurs/${id}`).json()
  return indicateurApiModelSchema.parse(json)
}

export const fetchIndividusForIndicateur = async (
  indicateurId: string,
  params: ListIndividusWithValeursQuery,
): Promise<IndividusWithValeursListApiModel> => {
  const json = await apiClient
    .get(`indicateurs/${indicateurId}/individus`, { searchParams: params })
    .json()
  return individusWithValeursListApiModelSchema.parse(json)
}

export const fetchValeursForIndicateur = async (
  indicateurId: string,
  params: ListValeursForIndicateurQuery,
): Promise<ValeurAvancementListApiModel> => {
  const json = await apiClient
    .get(`indicateurs/${indicateurId}/valeurs`, {
      searchParams: {
        individus: params.individus.join(','),
        ...(params.dateDebut ? { dateDebut: params.dateDebut } : {}),
        ...(params.dateFin ? { dateFin: params.dateFin } : {}),
        ...(params.dateTrunc ? { dateTrunc: params.dateTrunc } : {}),
        ...(params.modalites?.length ? { modalites: params.modalites.join(',') } : {}),
      },
    })
    .json()
  return valeurAvancementListApiModelSchema.parse(json)
}

export const fetchValeursByCombinaison = async ({
  indicateurId,
  params,
}: {
  indicateurId: string
  params: ListValeursByCombinaisonQuery
}): Promise<ValeursByCombinaisonListApiModel> => {
  const json = await apiClient
    .get(`indicateurs/${indicateurId}/valeurs-par-combinaison`, { searchParams: params })
    .json()
  return valeursByCombinaisonListApiModelSchema.parse(json)
}

export const fetchValeursByIndividu = async ({
  indicateurId,
  params,
}: {
  indicateurId: string
  params: ListValeursByIndividuQuery
}): Promise<ValeursByIndividuListApiModel> => {
  const json = await apiClient
    .get(`indicateurs/${indicateurId}/valeurs-par-individu`, {
      searchParams: {
        individus: params.individus.join(','),
        ...(params.dateTrunc ? { dateTrunc: params.dateTrunc } : {}),
        ...(params.modalites?.length ? { modalites: params.modalites.join(',') } : {}),
      },
    })
    .json()
  return valeursByIndividuListApiModelSchema.parse(json)
}

export const fetchValeursRemarquablesForIndicateur = async (
  indicateurId: string,
  params: ListValeursRemarquablesForIndicateurQuery,
): Promise<ValeursRemarquablesListApiModel> => {
  const json = await apiClient
    .get(`indicateurs/${indicateurId}/valeurs-remarquables`, {
      searchParams: {
        referentiels: params.referentiels.join(','),
        ...(params.dateTrunc ? { dateTrunc: params.dateTrunc } : {}),
        ...(params.modalites?.length ? { modalites: params.modalites.join(',') } : {}),
      },
    })
    .json()
  return valeursRemarquablesListApiModelSchema.parse(json)
}

export const fetchSyntheseIndividus = async (
  indicateurId: string,
  params: ListSyntheseIndividusQuery,
): Promise<SyntheseIndividusListApiModel> => {
  const json = await apiClient
    .get(`indicateurs/${indicateurId}/synthese-individus`, {
      searchParams: {
        individus: params.individus.join(','),
        ...(params.dateTrunc ? { dateTrunc: params.dateTrunc } : {}),
        ...(params.modalites?.length ? { modalites: params.modalites.join(',') } : {}),
      },
    })
    .json()
  return syntheseIndividusListApiModelSchema.parse(json)
}

export const fetchTauxProgressionForIndicateur = async (
  indicateurId: string,
  params: ListTauxProgressionQuery,
): Promise<TauxProgressionListApiModel> => {
  const json = await apiClient
    .get(`indicateurs/${indicateurId}/taux-progression`, {
      searchParams: {
        individus: params.individus.join(','),
        ...(params.dateDebut ? { dateDebut: params.dateDebut } : {}),
        ...(params.dateFin ? { dateFin: params.dateFin } : {}),
      },
    })
    .json()
  return tauxProgressionListApiModelSchema.parse(json)
}

// Sans `individus`, l'API lit chaque indicateur sur son individu racine. ky ignore
// les valeurs `undefined` dans `searchParams`.
export const fetchDernieresValeurs = async ({
  indicateurs,
  individus,
}: {
  indicateurs: ReadonlyArray<string>
  individus: ReadonlyArray<string> | undefined
}): Promise<DernieresValeursListApiModel> => {
  const json = await apiClient
    .get('dernieres-valeurs', {
      searchParams: { indicateurs: indicateurs.join(','), individus: individus?.join(',') },
    })
    .json()
  return dernieresValeursListApiModelSchema.parse(json)
}

export const fetchDerniersTauxProgression = async ({
  indicateurs,
  individus,
}: {
  indicateurs: ReadonlyArray<string>
  individus: ReadonlyArray<string> | undefined
}): Promise<DerniersTauxProgressionListApiModel> => {
  const json = await apiClient
    .get('taux-progression/indicateurs', {
      searchParams: { indicateurs: indicateurs.join(','), individus: individus?.join(',') },
    })
    .json()
  return derniersTauxProgressionListApiModelSchema.parse(json)
}
