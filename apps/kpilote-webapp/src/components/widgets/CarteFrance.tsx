import * as echarts from 'echarts'
import ReactECharts from 'echarts-for-react'
import { useMemo } from 'react'

import { type FranceGeoJson } from '@/assets/maps/geoJson'
import { type CarteClasse } from '@/components/widgets/carteClasses'
import { MapLegend } from '@/components/widgets/MapLegend'

export type CartePoint = {
  joinValue: string
  valeur: number
  nom: string
}

// Cadrage partagé entre le choroplèthe et l'overlay des frontières pour qu'ils
// se superposent exactement.
const LAYOUT = {
  aspectScale: 1,
  layoutCenter: ['50%', '50%'] as [string, string],
  layoutSize: '90%',
}

// Les cartes déjà données à ECharts, pour ne les enregistrer qu'une fois : l'appel
// reconstruit la géométrie.
const registeredMaps = new Map<string, FranceGeoJson>()

const ensureMapRegistered = ({
  mapName,
  geoJson,
}: {
  mapName: string
  geoJson: FranceGeoJson
}): void => {
  if (registeredMaps.get(mapName) === geoJson) return
  echarts.registerMap(mapName, geoJson)
  registeredMaps.set(mapName, geoJson)
}

// Contour de l'individu affiché sur la fiche : par défaut un jaune vif, absent des bleus
// du choroplèthe des valeurs. Une carte qui a du jaune dans ses classes en passe un autre.
const DEFAULT_SELECTION_COLOR = '#ffcc00'

// Couches des séries, de bas en haut. Au survol, ECharts passe la zone survolée au premier
// plan de sa couche : sans couches séparées, elle recouvrait les frontières blanches et
// débordait sur ses voisines, comme agrandie.
const Z_CHOROPLETHE = 2
const Z_FRONTIERES = 3
const Z_SELECTION = 4
const SELECTION_BORDER_WIDTH = 3

export function CarteFrance({
  mapName,
  geoJson,
  frontieres,
  points,
  classes,
  formatValeur,
  selectedJoinValue,
  selectionColor = DEFAULT_SELECTION_COLOR,
  onSelect,
}: {
  mapName: string
  geoJson: FranceGeoJson
  frontieres: FranceGeoJson
  points: ReadonlyArray<CartePoint>
  /** Légende : chaque point prend la couleur de la classe où tombe sa valeur. */
  classes: ReadonlyArray<CarteClasse>
  /** Texte de l'infobulle sous le nom de l'individu. */
  formatValeur: (valeur: number) => string
  /** Zone à entourer : celle de l'individu affiché. Null hors d'une fiche, ou sans zone. */
  selectedJoinValue: string | null
  /** Couleur du contour de la zone sélectionnée : absente des classes de la carte. */
  selectionColor?: string
  onSelect?: (joinValue: string) => void
}) {
  const frontieresMapName = `${mapName}__frontieres`
  // ECharts ne dessine qu'une fois les séries qui partagent une carte : le contour de la
  // sélection a la sienne, de même géométrie que le choroplèthe.
  const selectionMapName = `${mapName}__selection`

  // Pendant le rendu, pas dans un effet : ReactECharts applique l'option dans son propre
  // cycle de vie, qui passe avant les effets de ce composant. Au changement de
  // référentiel (régions puis départements), la carte n'était pas encore connue
  // d'ECharts et le graphique plantait.
  ensureMapRegistered({ mapName, geoJson })
  ensureMapRegistered({ mapName: frontieresMapName, geoJson: frontieres })
  ensureMapRegistered({ mapName: selectionMapName, geoJson })

  const option = useMemo(() => {
    const data = points.map((p) => ({ name: p.joinValue, value: p.valeur, nomLisible: p.nom }))

    const frontieresSeries = {
      type: 'map' as const,
      map: frontieresMapName,
      z: Z_FRONTIERES,
      ...LAYOUT,
      roam: false,
      silent: true,
      label: { show: false },
      emphasis: { disabled: true },
      tooltip: { show: false },
      itemStyle: {
        areaColor: 'transparent',
        // Frontières entre régions : trait épais uniforme par-dessus le choroplèthe.
        borderColor: '#ffffff',
        borderWidth: 2.4,
      },
    }

    // Tracée en dernier, par-dessus les frontières blanches qui recouvriraient le
    // contour : seule la zone sélectionnée a un trait, les autres restent invisibles.
    const selectionSeries = {
      type: 'map' as const,
      map: selectionMapName,
      nameProperty: 'code',
      z: Z_SELECTION,
      ...LAYOUT,
      roam: false,
      silent: true,
      label: { show: false },
      emphasis: { disabled: true },
      tooltip: { show: false },
      itemStyle: { areaColor: 'transparent', borderWidth: 0 },
      data: [
        {
          name: selectedJoinValue,
          itemStyle: {
            areaColor: 'transparent',
            borderColor: selectionColor,
            borderWidth: SELECTION_BORDER_WIDTH,
          },
        },
      ],
    }

    return {
      tooltip: {
        trigger: 'item' as const,
        formatter: (params: { name: string; value: unknown; data?: { nomLisible?: string } }) => {
          const label = params.data?.nomLisible ?? params.name
          if (typeof params.value !== 'number' || Number.isNaN(params.value)) {
            return `${label} : aucune valeur`
          }
          return `${label}<br/>${formatValeur(params.value)}`
        },
      },
      visualMap: {
        type: 'piecewise' as const,
        // Seul le choroplèthe (série 0) est coloré par la valeur.
        seriesIndex: 0,
        // La légende s'écrit en HTML sous la carte (`MapLegend`) : celle d'ECharts tient
        // sur une ligne et tronque les libellés longs.
        show: false,
        pieces: classes,
      },
      series: [
        {
          type: 'map' as const,
          map: mapName,
          nameProperty: 'code',
          z: Z_CHOROPLETHE,
          roam: false,
          ...LAYOUT,
          itemStyle: {
            // Liseré fin distinguant les départements au sein d'une même région.
            borderColor: '#ffffff',
            borderWidth: 0.5,
          },
          label: { show: false },
          emphasis: {
            label: { show: false },
            itemStyle: { areaColor: '#fbbf24' },
          },
          data,
        },
        frontieresSeries,
        ...(selectedJoinValue === null ? [] : [selectionSeries]),
      ],
    }
  }, [
    mapName,
    frontieresMapName,
    selectionMapName,
    points,
    classes,
    formatValeur,
    selectedJoinValue,
    selectionColor,
  ])

  const onEvents = useMemo(
    () => ({
      click: (params: { name?: unknown }) => {
        if (!onSelect) return
        if (typeof params.name !== 'string') return
        onSelect(params.name)
      },
    }),
    [onSelect],
  )

  return (
    <div className="space-y-2">
      <ReactECharts
        option={option}
        // La légende est sortie du canvas : la carte rend sa place, la hauteur totale
        // reste à peu près la même.
        style={{ height: 530, cursor: onSelect ? 'pointer' : 'default' }}
        onEvents={onEvents}
        notMerge
      />
      <MapLegend classes={classes} />
    </div>
  )
}
