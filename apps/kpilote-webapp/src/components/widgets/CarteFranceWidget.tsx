import { type WidgetApiModel } from '@pilote/kpilote-shared/widget'
import { useSuspenseQueries } from '@tanstack/react-query'
import { useMemo } from 'react'

import { type FranceGeoJson } from '@/assets/maps/geoJson'
import { CarteFrance } from '@/components/widgets/CarteFrance'
import { buildCarteClasses } from '@/components/widgets/carteClasses'
import { buildCarteFranceBindings, findJoinValue } from '@/components/widgets/carteFranceData'
import { useSelectIndividuOnCarte } from '@/components/widgets/useSelectIndividuOnCarte'
import { formatNumberFr } from '@/lib/format'
import { indicateurValeursRemarquablesQueryOptions } from '@/queries/indicateurs'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'

export function CarteFranceWidget({
  indicateurId,
  referentielId,
  modalites = [],
  mapName,
  geoJson,
  frontieres,
  interactive = true,
  individuId,
}: {
  widget: WidgetApiModel
  indicateurId: string
  referentielId: string
  /** Indicateur à axes : la carte porte sur ces modalités (vide : « Tous »). */
  modalites?: ReadonlyArray<string>
  /** Individu affiché sur la fiche : sa zone est entourée. */
  individuId?: string | undefined
  mapName: string
  geoJson: FranceGeoJson
  frontieres: FranceGeoJson
  /** Hors de la page de l'indicateur (un dashboard de l'assistant), un clic ne navigue pas. */
  interactive?: boolean
}) {
  const [{ data: individus }, { data: remarquables }] = useSuspenseQueries({
    queries: [
      referentielIndividusQueryOptions(referentielId),
      indicateurValeursRemarquablesQueryOptions(indicateurId, referentielId, modalites),
    ],
  })

  const contributions = useMemo(
    () => remarquables.items.find((r) => r.referentiel === referentielId)?.contributions ?? [],
    [remarquables, referentielId],
  )

  const { points, individuIdByJoinValue } = useMemo(
    () => buildCarteFranceBindings({ individus, valeurs: contributions }),
    [individus, contributions],
  )
  const classes = useMemo(() => buildCarteClasses(points.map((point) => point.valeur)), [points])
  const handleSelect = useSelectIndividuOnCarte({ referentielId, individuIdByJoinValue })

  return (
    <CarteFrance
      mapName={mapName}
      geoJson={geoJson}
      frontieres={frontieres}
      points={points}
      classes={classes}
      selectedJoinValue={findJoinValue({ individus, individuId })}
      formatValeur={formatNumberFr}
      {...(interactive ? { onSelect: handleSelect } : {})}
    />
  )
}
