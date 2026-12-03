import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQuery } from '@tanstack/react-query'

import { RepartitionIndividus } from '@/components/indicateurs/RepartitionIndividus'
import { WidgetRenderer } from '@/components/widgets/WidgetRenderer'
import { Card } from '@pilote/kpilote-ui/Card'
import { referentielQueryOptions } from '@/queries/referentiels'

export function IndicateurRepartition({
  indicateurId,
  individuId,
  referentielId,
  modalites,
  unite,
}: {
  indicateurId: string
  individuId: string
  referentielId: string
  modalites: ReadonlyArray<string>
  unite: UniteIndicateurApiModel | null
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
      <RepartitionIndividus
        indicateurId={indicateurId}
        individuId={individuId}
        referentielId={referentielId}
        modalites={modalites}
        unite={unite}
      />
    </div>
  )
}
