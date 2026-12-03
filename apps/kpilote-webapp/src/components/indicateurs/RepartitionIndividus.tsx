import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'
import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { type ReactNode, startTransition, useState } from 'react'

import { analytics } from '@/analytics/tracker'
import { formatNombreIndividus } from '@/components/indicateurs/individusAvecValeur'
import {
  buildRepartitionLignes,
  nextTriValeur,
  type RepartitionTri,
} from '@/components/indicateurs/repartitionLignes'
import { formatNumberFr } from '@/lib/format'
import { indicateurValeursRemarquablesQueryOptions } from '@/queries/indicateurs'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'
import { Card } from '@pilote/kpilote-ui/Card'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { Text } from '@pilote/kpilote-ui/Typography'
import { clsxm } from '@pilote/kpilote-ui/clsxm'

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
  const navigate = useNavigate()
  const [{ data: individus }, { data: remarquables }] = useSuspenseQueries({
    queries: [
      referentielIndividusQueryOptions(referentielId),
      indicateurValeursRemarquablesQueryOptions(indicateurId, referentielId, modalites),
    ],
  })
  const contributions =
    remarquables.items.find((item) => item.referentiel === referentielId)?.contributions ?? []
  const [tri, setTri] = useState<RepartitionTri>('valeur-desc')
  const lignes = buildRepartitionLignes({ individus, contributions, tri })

  const selectIndividu = (individuSelectionne: string): void => {
    analytics.trackEvent(
      analyticsEvents.indicateur.individuChange({ referentiel_id: referentielId, source: 'list' }),
    )
    startTransition(() => {
      void navigate({
        to: '.',
        search: (prev) => ({ ...prev, individu: individuSelectionne, referentiel: referentielId }),
        resetScroll: false,
      })
    })
  }

  const titre = unite?.abbreviation
    ? `Répartition par individu (${unite.abbreviation})`
    : 'Répartition par individu'

  return (
    <Card kicker={titre} className="overflow-hidden">
      {lignes.length === 0 ? (
        <EmptyState title="Aucune valeur pour ce référentiel." />
      ) : (
        <>
          <Text tone="muted" className="-mt-2">
            {formatNombreIndividus(lignes.length)}
          </Text>
          <div className="-mx-6 mt-4 flex justify-between border-y border-border bg-surface-muted px-6 py-2.5 sm:-mx-8 sm:px-8">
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
          </div>
          {/* Hauteur bornée sur celle de la carte voisine : une longue liste défile dans le
              bloc. Les marges négatives, compensées par le padding des lignes, étendent le
              survol d'un bord à l'autre et collent la barre de défilement au bord de la carte. */}
          <ul className="-mx-6 -mb-6 max-h-[560px] overflow-y-auto pb-6 sm:-mx-8 sm:-mb-8 sm:pb-8">
            {lignes.map((ligne) => {
              const isCurrent = ligne.individuId === individuId
              return (
                <li key={ligne.individuId}>
                  <button
                    type="button"
                    aria-current={isCurrent ? 'true' : undefined}
                    onClick={() => selectIndividu(ligne.individuId)}
                    className={clsxm(
                      'block w-full border-b border-border px-6 py-2.5 text-left hover:bg-surface-muted sm:px-8',
                      isCurrent && 'bg-surface-tinted',
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-4 text-sm">
                      <span className={clsxm(isCurrent && 'font-bold text-primary')}>
                        {ligne.nom}
                      </span>
                      <span className="font-bold tabular-nums">{formatNumberFr(ligne.valeur)}</span>
                    </span>
                    <span
                      aria-hidden
                      className="mt-1.5 block h-1 rounded-xs bg-primary"
                      style={{ width: `${ligne.ratio * 100}%` }}
                    />
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Card>
  )
}

type SensTri = 'asc' | 'desc'

const SENS_VALEUR_BY_TRI: Record<RepartitionTri, SensTri | null> = {
  'valeur-desc': 'desc',
  'valeur-asc': 'asc',
  nom: null,
}

const LIBELLE_SENS: Record<SensTri, string> = {
  asc: 'ordre croissant',
  desc: 'ordre décroissant',
}

function EnTeteTri({
  actif,
  sens,
  onClick,
  children,
}: {
  actif: boolean
  sens: SensTri | null
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={clsxm(
        'inline-flex items-center gap-1 text-xs font-bold text-text hover:text-primary hover:underline',
        actif && 'text-primary',
      )}
    >
      {children}
      {sens === 'asc' ? <ArrowUp aria-hidden className="size-3.5" /> : null}
      {sens === 'desc' ? <ArrowDown aria-hidden className="size-3.5" /> : null}
      {sens ? <span className="sr-only">, {LIBELLE_SENS[sens]}</span> : null}
    </button>
  )
}
