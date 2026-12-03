import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'
import { useState } from 'react'

import {
  buildRepartitionLignes,
  nextTriValeur,
  type RepartitionTri,
} from '@/components/indicateurs/repartitionLignes'
import {
  EnTeteTri,
  RepartitionListe,
  type SensTri,
} from '@/components/indicateurs/RepartitionListe'
import { useSelectIndividu } from '@/components/indicateurs/useSelectIndividu'
import { formatNumberFr } from '@/lib/format'
import { indicateurValeursRemarquablesQueryOptions } from '@/queries/indicateurs'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'

const SENS_VALEUR_BY_TRI: Record<RepartitionTri, SensTri | null> = {
  'valeur-desc': 'desc',
  'valeur-asc': 'asc',
  nom: null,
}

export function RepartitionIndividus({
  indicateurId,
  individuId,
  referentielId,
  modalites,
  unite,
}: {
  indicateurId: string
  /** Individu affiché sur la fiche : sa ligne est mise en évidence. */
  individuId: string
  referentielId: string
  modalites: ReadonlyArray<string>
  unite: UniteIndicateurApiModel | null
}) {
  const [{ data: individus }, { data: remarquables }] = useSuspenseQueries({
    queries: [
      referentielIndividusQueryOptions(referentielId),
      indicateurValeursRemarquablesQueryOptions(indicateurId, referentielId, modalites),
    ],
  })
  const contributions =
    remarquables.items.find((item) => item.referentiel === referentielId)?.contributions ?? []
  const [tri, setTri] = useState<RepartitionTri>('valeur-desc')
  const selectIndividu = useSelectIndividu({ referentielId, source: 'list' })

  const titre = unite?.abbreviation
    ? `Répartition par individu (${unite.abbreviation})`
    : 'Répartition par individu'

  return (
    <RepartitionListe
      titre={titre}
      emptyTitle="Aucune valeur pour ce référentiel."
      individuId={individuId}
      onSelect={selectIndividu}
      enTetes={
        <>
          <EnTeteTri
            actif={tri === 'nom'}
            sens={tri === 'nom' ? 'asc' : null}
            onClick={() => setTri('nom')}
          >
            Individu
          </EnTeteTri>
          <EnTeteTri
            actif={tri !== 'nom'}
            sens={SENS_VALEUR_BY_TRI[tri]}
            onClick={() => setTri(nextTriValeur(tri))}
          >
            Valeur
          </EnTeteTri>
        </>
      }
      lignes={buildRepartitionLignes({ individus, contributions, tri }).map((ligne) => ({
        individuId: ligne.individuId,
        nom: ligne.nom,
        detail: <span className="font-bold tabular-nums">{formatNumberFr(ligne.valeur)}</span>,
        complement: (
          <span
            aria-hidden
            className="mt-1.5 block h-1 rounded-xs bg-primary"
            style={{ width: `${ligne.ratio * 100}%` }}
          />
        ),
      }))}
    />
  )
}
