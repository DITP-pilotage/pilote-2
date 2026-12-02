import {
  type DernierNiveauConfianceApiModel,
  type DernierNiveauConfianceIndividuApiModel,
} from '@pilote/kpilote-shared/niveauConfiance'
import { type QueryKey, queryOptions } from '@tanstack/react-query'

import {
  fetchDerniersNiveauxConfiance,
  fetchDerniersNiveauxConfianceForIndicateur,
} from '@/api/niveauConfiance'
import { createBatchersBySelection } from '@/lib/batchersBySelection'

import { DEFAULT_STALE_TIME } from './utils'

const getBatcher = createBatchersBySelection<DernierNiveauConfianceApiModel>(
  async ({ indicateurs, individus }) =>
    (await fetchDerniersNiveauxConfiance({ indicateurs, individus })).items,
)

export const dernierNiveauConfianceKeys = {
  all: ['dernier-niveau-confiance'] as const,
}

// Clé : [...all, individus, indicateurId].
export const isDernierNiveauConfianceQueryFor = (
  queryKey: QueryKey,
  indicateurId: string,
): boolean => queryKey[2] === indicateurId

export const dernierNiveauConfianceQueryOptions = ({
  individus,
  indicateurId,
}: {
  individus: ReadonlyArray<string> | undefined
  indicateurId: string
}) =>
  queryOptions({
    queryKey: [...dernierNiveauConfianceKeys.all, individus ?? null, indicateurId],
    queryFn: (): Promise<DernierNiveauConfianceApiModel | null> =>
      getBatcher(individus).fetch(indicateurId),
    staleTime: DEFAULT_STALE_TIME,
  })

// --- Individus d'un référentiel, pour un indicateur ---------------------------

export const derniersNiveauxConfianceIndividusKeys = {
  // Préfixe : une écriture sur un individu invalide tous les référentiels de l'indicateur.
  parIndicateur: (indicateurId: string) =>
    ['indicateur', indicateurId, 'derniers-niveaux-confiance'] as const,
  parReferentiel: ({
    indicateurId,
    referentielId,
  }: {
    indicateurId: string
    referentielId: string
  }) =>
    [...derniersNiveauxConfianceIndividusKeys.parIndicateur(indicateurId), referentielId] as const,
}

export const derniersNiveauxConfianceIndividusQueryOptions = ({
  indicateurId,
  referentielId,
}: {
  indicateurId: string
  referentielId: string
}) =>
  queryOptions({
    queryKey: derniersNiveauxConfianceIndividusKeys.parReferentiel({ indicateurId, referentielId }),
    queryFn: async (): Promise<ReadonlyArray<DernierNiveauConfianceIndividuApiModel>> =>
      (await fetchDerniersNiveauxConfianceForIndicateur({ indicateurId, referentielId })).items,
    staleTime: DEFAULT_STALE_TIME,
  })
