import { useSuspenseQuery } from '@tanstack/react-query'

import { WidgetRenderer } from '@/components/widgets/WidgetRenderer'
import { Card } from '@pilote/kpilote-ui/Card'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { referentielQueryOptions } from '@/queries/referentiels'

export function IndicateurRepartition({
  indicateurId,
  referentielId,
  modalites,
}: {
  indicateurId: string
  referentielId: string
  modalites: ReadonlyArray<string>
}) {
  const { data: referentiel } = useSuspenseQuery(referentielQueryOptions(referentielId))
  // TODO : un référentiel n'a qu'un widget carto à ce jour. S'il en déclare
  // plusieurs, seul le premier s'affiche.
  const carte = referentiel.widgets[0]

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {carte ? (
        <Card kicker={carte.nom}>
          <WidgetRenderer
            widget={carte}
            indicateurId={indicateurId}
            referentielId={referentielId}
            modalites={modalites}
          />
        </Card>
      ) : null}
      <Card kicker="Répartition par individu">
        <EmptyState title="Bientôt disponible" />
      </Card>
    </div>
  )
}
