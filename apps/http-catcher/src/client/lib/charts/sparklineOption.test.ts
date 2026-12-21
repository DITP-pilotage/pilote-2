import { buildSparklineOption } from '@/client/lib/charts/sparklineOption'

describe('buildSparklineOption', () => {
  it('trace les valeurs sans axe ni infobulle, dans la teinte demandée', () => {
    const option = buildSparklineOption({ values: [0, 2, 1], color: 'chart-1' })

    expect(option.xAxis.show).toBe(false)
    expect(option.yAxis.show).toBe(false)
    expect(option.tooltip.show).toBe(false)
    expect(option.series[0]).toMatchObject({ data: [0, 2, 1], itemStyle: { color: 'chart-1' } })
  })

  it("garde l'axe ouvert quand tout est à zéro, pour une ligne de base plate", () => {
    expect(buildSparklineOption({ values: [0, 0], color: 'chart-1' }).yAxis.max).toBe(1)
  })

  it("laisse l'axe suivre le maximum dès qu'une valeur existe", () => {
    expect(buildSparklineOption({ values: [0, 4], color: 'chart-1' }).yAxis.max).toBe(4)
  })
})
