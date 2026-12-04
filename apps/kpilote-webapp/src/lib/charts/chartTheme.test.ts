import { describe, expect, it } from 'vitest'

import { buildChartTheme, type ChartTokens } from '@/lib/charts/chartTheme'

const tokens: ChartTokens = {
  fontFamily: 'Marianne, sans-serif',
  text: 'text',
  textMuted: 'text-muted',
  textSubtle: 'text-subtle',
  surface: 'surface',
  border: 'border',
  borderStrong: 'border-strong',
  borderSubtle: 'border-subtle',
  primary: 'primary',
  series: ['chart-1', 'chart-2', 'chart-3'],
}

describe('buildChartTheme', () => {
  it('applique la police et les gris du thème aux textes et aux axes', () => {
    const theme = buildChartTheme(tokens)

    expect(theme.textStyle).toEqual({ fontFamily: 'Marianne, sans-serif', color: 'text-muted' })
    expect(theme.valueAxis.axisLabel.color).toBe('text-subtle')
    expect(theme.valueAxis.splitLine.lineStyle.color).toBe('border-subtle')
    expect(theme.tooltip.textStyle.color).toBe('text')
  })

  it("attribue les teintes des séries dans l'ordre du thème", () => {
    expect(buildChartTheme(tokens).color).toEqual(['chart-1', 'chart-2', 'chart-3'])
  })
})
