import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'

import { countIndividusAvecValeur } from '@/components/indicateurs/individusAvecValeur'
import { RepartitionIndividus } from '@/components/indicateurs/RepartitionIndividus'
import { hasWidgetRenderer, WidgetRenderer } from '@/components/widgets/WidgetRenderer'
import { Card } from '@pilote/kpilote-ui/Card'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { clsxm } from '@pilote/kpilote-ui/clsxm'
import { formatTitleWithUnite } from '@/lib/format'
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
    // Sans carte, la liste prend toute la largeur. Côte à côte, les deux blocs ont la
    // hauteur de la carte : la liste s'y étire et défile (`fillHeight`). grid-cols-1 :
    // sur une colonne, celle-ci peut rétrécir sous la largeur du canvas de la carte au
    // redimensionnement.
    <div className={clsxm('grid grid-cols-1 gap-5', carte && 'lg:grid-cols-2')}>
      {carte ? (
        // min-w-0 : le canvas de la carte ne doit pas élargir la colonne au redimensionnement.
        <Card
          title={formatTitleWithUnite({ title: 'Carte des valeurs', unite })}
          className="min-w-0"
        >
          <WidgetRenderer
            widget={carte}
            indicateurId={indicateurId}
            referentielId={referentielId}
            individuId={individuId}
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
        fillHeight={Boolean(carte)}
      />
    </div>
  )
}
