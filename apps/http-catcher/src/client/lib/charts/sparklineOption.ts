const TRANSITION_MS = 300
const BAR_OPACITY = 0.45

/**
 * Mini-graphique d'un chiffre clé : la même série que le chiffre, tranche par tranche, sans axe
 * ni infobulle. Il donne l'allure, le chiffre donne la valeur.
 */
export const buildSparklineOption = ({
  values,
  color,
}: {
  values: ReadonlyArray<number>
  color: string
}) => ({
  animationDuration: TRANSITION_MS,
  animationDurationUpdate: TRANSITION_MS,
  grid: { top: 2, right: 0, bottom: 0, left: 0 },
  tooltip: { show: false },
  xAxis: { type: 'category', show: false, data: values.map((_value, index) => index) },
  // Sans maximum, une série tout à zéro se dessinerait au milieu de la hauteur.
  yAxis: { type: 'value', show: false, min: 0, max: Math.max(1, ...values) },
  series: [
    {
      type: 'bar',
      silent: true,
      barCategoryGap: '25%',
      itemStyle: { color, opacity: BAR_OPACITY },
      data: [...values],
    },
  ],
})
