import type { IndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { analyticsEvents, type AnalyticsSource } from '@pilote/kpilote-shared/analytics/events'
import { Link } from '@tanstack/react-router'
import { type ReactNode, Suspense } from 'react'

import {
  IndicateurAvancement,
  IndicateurAvancementSkeleton,
} from '@/components/indicateurs/IndicateurAvancement'
import { IndicateurCardIndividu } from '@/components/indicateurs/IndicateurCardIndividu'
import { analytics } from '@/analytics/tracker'
import { type ReferentielGroup } from '@/lib/individus/hierarchy'
import { type CardReading, findReadIndividu } from '@/lib/individus/selection'
import { EntityCard } from '@pilote/kpilote-ui/EntityCard'

// Sans `lecture`, la carte n'affiche pas d'avancement.
export function IndicateurCard({
  indicateur,
  reading,
  groups,
  source,
  collectionId,
  actions,
}: {
  indicateur: Pick<
    IndicateurApiModel,
    'id' | 'nom' | 'unite' | 'sensSouhaite' | 'cibleAttendue' | 'referentiels'
  >
  reading?: CardReading | undefined
  // Stacks de référentiels, pour nommer l'individu sur lequel la carte est lue.
  groups: ReadonlyArray<ReferentielGroup>
  source: AnalyticsSource
  collectionId?: string | undefined
  // Actions de la carte (épingle…), hors du lien vers la fiche.
  actions?: ReactNode
}) {
  return (
    <EntityCard
      asChild
      title={indicateur.nom}
      subtitle={
        reading && !reading.isUnavailable ? (
          <Suspense
            fallback={<span className="block h-4.5 w-32 animate-pulse rounded-sm bg-border" />}
          >
            <IndicateurCardIndividu
              indicateurId={indicateur.id}
              individus={reading.individus}
              groups={groups}
              selectedIndividuId={findReadIndividu({
                reading,
                nodes: groups.flatMap((group) => group.nodes),
                referentielIds: indicateur.referentiels.map((referentiel) => referentiel.id),
              })}
            />
          </Suspense>
        ) : undefined
      }
      actions={actions}
      unavailable={
        reading?.isUnavailable
          ? 'Le périmètre sélectionné ne permet pas d’afficher les données. Changez de périmètre pour consulter cet indicateur.'
          : undefined
      }
      body={
        reading ? (
          <Suspense fallback={<IndicateurAvancementSkeleton />}>
            <IndicateurAvancement
              indicateurId={indicateur.id}
              individus={reading.individus}
              unite={indicateur.unite}
              sensSouhaite={indicateur.sensSouhaite}
              cibleAttendue={indicateur.cibleAttendue}
            />
          </Suspense>
        ) : undefined
      }
    >
      <Link
        to="/indicateurs/$id"
        params={{ id: indicateur.id }}
        search={reading?.link ?? {}}
        onClick={() =>
          analytics.trackEvent(
            analyticsEvents.indicateur.open({
              entity_id: indicateur.id,
              source,
              ...(collectionId ? { collection_id: collectionId } : {}),
            }),
          )
        }
      />
    </EntityCard>
  )
}
