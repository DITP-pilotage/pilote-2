import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'

import {
  countIndividusAvecValeur,
  formatNombreIndividus,
} from '@/components/indicateurs/individusAvecValeur'
import { RepartitionIndividus } from '@/components/indicateurs/RepartitionIndividus'
import { hasWidgetRenderer, WidgetRenderer } from '@/components/widgets/WidgetRenderer'
import { Card } from '@pilote/kpilote-ui/Card'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { Text } from '@pilote/kpilote-ui/Typography'
import { clsxm } from '@pilote/kpilote-ui/clsxm'
import { indicateurValeursRemarquablesQueryOptions } from '@/queries/indicateurs'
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
  const [{ data: referentiel }, { data: remarquables }] = useSuspenseQueries({
    queries: [
      referentielQueryOptions(referentielId),
      indicateurValeursRemarquablesQueryOptions(indicateurId, referentielId, modalites),
    ],
  })
  const nombreIndividus = countIndividusAvecValeur({ remarquables, referentielId })
  if (nombreIndividus === 0) return <EmptyState title="Aucune valeur pour ce référentiel." />

  // TODO : un référentiel n'a qu'un widget carto à ce jour. S'il en déclare
  // plusieurs, seul le premier s'affiche.
  const carte = referentiel.widgets.find((widget) => hasWidgetRenderer(widget.type))

  return (
    // Sans carte, la liste prend toute la largeur.
    <div className={clsxm('grid gap-6', carte && 'lg:grid-cols-2')}>
      {carte ? (
        <Card
          kicker={
            unite?.abbreviation ? `Carte des valeurs (${unite.abbreviation})` : 'Carte des valeurs'
          }
        >
          <Text tone="muted" className="-mt-2 mb-4">
            {formatNombreIndividus(nombreIndividus)}
          </Text>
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
