import { type WidgetApiModel } from '@pilote/kpilote-shared/widget'

import {
  franceDepartementsFrontieresGeoJson,
  franceDepartementsGeoJson,
  franceRegionsGeoJson,
} from '@/assets/maps'
import { CarteFranceWidget } from '@/components/widgets/CarteFranceWidget'

type WidgetRendererProps = {
  widget: WidgetApiModel
  indicateurId: string
  referentielId: string
  modalites?: ReadonlyArray<string>
  interactive?: boolean
}

const RENDERERS: Record<string, (props: WidgetRendererProps) => React.ReactNode> = {
  'carte-france-departements': (props) => (
    <CarteFranceWidget
      {...props}
      mapName="france-departements"
      geoJson={franceDepartementsGeoJson}
      frontieres={franceDepartementsFrontieresGeoJson}
    />
  ),
  'carte-france-regions': (props) => (
    <CarteFranceWidget
      {...props}
      mapName="france-regions"
      geoJson={franceRegionsGeoJson}
      frontieres={franceRegionsGeoJson}
    />
  ),
}

// Un type de widget sans rendu connu afficherait un bloc vide : on l'écarte en amont.
export const hasWidgetRenderer = (type: string): boolean => type in RENDERERS

export function WidgetRenderer(props: WidgetRendererProps) {
  const renderer = RENDERERS[props.widget.type]
  if (!renderer) return null
  return <>{renderer(props)}</>
}
