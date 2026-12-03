import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'
import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { startTransition } from 'react'

import { analytics } from '@/analytics/tracker'
import { formatNombreIndividus } from '@/components/indicateurs/individusAvecValeur'
import { buildRepartitionLignes } from '@/components/indicateurs/repartitionLignes'
import { formatNumberFr } from '@/lib/format'
import { indicateurValeursRemarquablesQueryOptions } from '@/queries/indicateurs'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'
import { Card } from '@pilote/kpilote-ui/Card'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { Text } from '@pilote/kpilote-ui/Typography'

export function RepartitionIndividus({
  indicateurId,
  referentielId,
  modalites,
  unite,
}: {
  indicateurId: string
  referentielId: string
  modalites: ReadonlyArray<string>
  unite: UniteIndicateurApiModel | null
}) {
  const navigate = useNavigate()
  const [{ data: individus }, { data: remarquables }] = useSuspenseQueries({
    queries: [
      referentielIndividusQueryOptions(referentielId),
      indicateurValeursRemarquablesQueryOptions(indicateurId, referentielId, modalites),
    ],
  })
  const contributions =
    remarquables.items.find((item) => item.referentiel === referentielId)?.contributions ?? []
  const lignes = buildRepartitionLignes({ individus, contributions })

  const selectIndividu = (individuId: string): void => {
    analytics.trackEvent(
      analyticsEvents.indicateur.individuChange({ referentiel_id: referentielId, source: 'list' }),
    )
    startTransition(() => {
      void navigate({
        to: '.',
        search: (prev) => ({ ...prev, individu: individuId, referentiel: referentielId }),
        resetScroll: false,
      })
    })
  }

  const titre = unite?.abbreviation
    ? `Répartition par individu (${unite.abbreviation})`
    : 'Répartition par individu'

  return (
    <Card kicker={titre}>
      {lignes.length === 0 ? (
        <EmptyState title="Aucune valeur pour ce référentiel." />
      ) : (
        <>
          <Text tone="muted" className="-mt-2 mb-4">
            {formatNombreIndividus(lignes.length)}
          </Text>
          {/* Hauteur bornée sur celle de la carte voisine : une longue liste défile dans le
              bloc. La marge négative, compensée par le padding, colle la barre de
              défilement au bord de la carte. */}
          <ul className="-mr-6 max-h-[560px] space-y-1 overflow-y-auto pr-6 sm:-mr-8 sm:pr-8">
            {lignes.map((ligne) => (
              <li key={ligne.individuId}>
                <button
                  type="button"
                  onClick={() => selectIndividu(ligne.individuId)}
                  className="w-full rounded-md px-2 py-1.5 text-left hover:bg-primary-tinted"
                >
                  <span className="flex items-baseline justify-between gap-4 text-sm">
                    <span>{ligne.nom}</span>
                    <span className="font-semibold tabular-nums">
                      {formatNumberFr(ligne.valeur)}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className="mt-1 block h-2 bg-primary"
                    style={{ width: `${ligne.ratio * 100}%` }}
                  />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}
