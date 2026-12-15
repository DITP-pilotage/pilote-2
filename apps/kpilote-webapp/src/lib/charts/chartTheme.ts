import { once } from 'es-toolkit'

// Un graphique ECharts se dessine sur un canvas : il ne lit pas les classes Tailwind.
// Le thème partagé reprend donc les tokens de `@pilote/kpilote-ui/theme.css` (police
// Marianne, gris, teintes de séries) pour que tous les graphiques parlent la même langue
// visuelle que le reste de la page.

export type ChartTokens = {
  fontFamily: string
  text: string
  textMuted: string
  textSubtle: string
  surface: string
  border: string
  borderStrong: string
  borderSubtle: string
  /** Série unique d'un graphique : la valeur suivie, en bleu France. */
  primary: string
  /** Teintes des séries multiples, dans l'ordre fixe du thème. */
  series: ReadonlyArray<string>
}

const SERIES_TOKENS = [
  '--color-chart-1',
  '--color-chart-2',
  '--color-chart-3',
  '--color-chart-4',
  '--color-chart-5',
  '--color-chart-6',
  '--color-chart-7',
  '--color-chart-8',
] as const

// Valeur d'un token du thème : un canvas (ECharts) ne lit pas les classes Tailwind.
export const readToken = (name: `--${string}`): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim()

const readChartTokens = (): ChartTokens => ({
  fontFamily: readToken('--font-sans'),
  text: readToken('--color-text'),
  textMuted: readToken('--color-text-muted'),
  textSubtle: readToken('--color-text-subtle'),
  surface: readToken('--color-surface'),
  border: readToken('--color-border'),
  borderStrong: readToken('--color-border-strong'),
  borderSubtle: readToken('--color-border-subtle'),
  primary: readToken('--color-primary'),
  series: SERIES_TOKENS.map(readToken),
})

const AXIS_FONT_SIZE = 12

// Thème ECharts : ce que tous les graphiques partagent. Les axes s'effacent derrière
// les données (pas de trait d'axe, graduations en gris clair), les textes portent les
// gris du thème et jamais la couleur d'une série.
export const buildChartTheme = (tokens: ChartTokens) => ({
  color: [...tokens.series],
  textStyle: { fontFamily: tokens.fontFamily, color: tokens.textMuted },
  title: {
    textStyle: { color: tokens.textSubtle, fontSize: AXIS_FONT_SIZE, fontWeight: 'normal' },
  },
  line: {
    symbol: 'circle',
    symbolSize: 6,
    smooth: false,
    lineStyle: { width: 2 },
  },
  categoryAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: tokens.textSubtle, fontSize: AXIS_FONT_SIZE },
    splitLine: { show: false },
  },
  valueAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: tokens.textSubtle, fontSize: AXIS_FONT_SIZE },
    splitLine: { lineStyle: { color: tokens.borderSubtle } },
  },
  legend: {
    // Le trait de la légende est celui de la série, plein ou pointillé. Sa hauteur réduit
    // le point de la courbe à l'épaisseur du trait.
    icon: 'inherit',
    itemWidth: 24,
    itemHeight: 3,
    itemGap: 16,
    textStyle: { color: tokens.textMuted, fontSize: AXIS_FONT_SIZE },
    pageTextStyle: { color: tokens.textSubtle },
    pageIconColor: tokens.textMuted,
    pageIconInactiveColor: tokens.borderStrong,
  },
  tooltip: {
    backgroundColor: tokens.surface,
    borderColor: tokens.border,
    borderWidth: 1,
    padding: [8, 10],
    textStyle: { fontFamily: tokens.fontFamily, color: tokens.text, fontSize: 13 },
    axisPointer: {
      lineStyle: { color: tokens.borderStrong },
      crossStyle: { color: tokens.borderStrong },
    },
  },
})

export type ChartTheme = ReturnType<typeof buildChartTheme>

// Les tokens se lisent une fois, au premier graphique affiché : la feuille de style est
// alors chargée, et le thème ne change pas en cours de session.
export const getChartTheme = once((): { tokens: ChartTokens; theme: ChartTheme } => {
  const tokens = readChartTokens()
  return { tokens, theme: buildChartTheme(tokens) }
})
