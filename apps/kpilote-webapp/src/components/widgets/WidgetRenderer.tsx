import { type WidgetApiModel } from '@pilote/kpilote-shared/widget'

import {
  franceDepartementsFrontieresGeoJson,
  franceDepartementsGeoJson,
  franceRegionsGeoJson,
} from '@/assets/maps'
import { type FranceGeoJson } from '@/assets/maps/geoJson'
import { CarteConfianceWidget } from '@/components/widgets/CarteConfianceWidget'
import { CarteFranceWidget } from '@/components/widgets/CarteFranceWidget'

type WidgetRendererProps = {
  widget: WidgetApiModel
  indicateurId: string
  referentielId: string
  /** Individu affiché sur la fiche : sa zone est entourée sur la carte. */
  individuId?: string | undefined
  modalites?: ReadonlyArray<string>
  interactive?: boolean
  /** Ce qui colore la carte : la dernière valeur, ou le dernier niveau de confiance. */
  colorBy?: 'valeur' | 'confiance'
}

type CarteGeometrie = {
  mapName: string
  geoJson: FranceGeoJson
  frontieres: FranceGeoJson
}

const GEOMETRIES: Record<string, CarteGeometrie> = {
  'carte-france-departements': {
    mapName: 'france-departements',
    geoJson: franceDepartementsGeoJson,
    frontieres: franceDepartementsFrontieresGeoJson,
  },
  'carte-france-regions': {
    mapName: 'france-regions',
    geoJson: franceRegionsGeoJson,
    frontieres: franceRegionsGeoJson,
  },
}

// Un type de widget sans rendu connu afficherait un bloc vide : on l'écarte en amont.
export const hasWidgetRenderer = (type: string): boolean => type in GEOMETRIES

export function WidgetRenderer({ colorBy = 'valeur', ...props }: WidgetRendererProps) {
  const geometrie = GEOMETRIES[props.widget.type]
  if (!geometrie) return null
  if (colorBy === 'confiance') {
    return (
      <CarteConfianceWidget
        indicateurId={props.indicateurId}
        referentielId={props.referentielId}
        individuId={props.individuId}
        {...geometrie}
      />
    )
  }
  return <CarteFranceWidget {...props} {...geometrie} />
}
