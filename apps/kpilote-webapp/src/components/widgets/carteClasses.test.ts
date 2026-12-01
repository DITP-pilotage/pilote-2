import { describe, expect, it } from 'vitest'

import { buildCarteClasses } from '@/components/widgets/carteClasses'

describe('buildCarteClasses', () => {
  it('découpe les valeurs en cinq classes aux bornes arrondies', () => {
    const classes = buildCarteClasses([96.4, 762.23, 2870.64, 3420.15, 4215.76, 5310.42, 12480.3])

    expect(classes.map(({ gte, lt }) => ({ gte, lt }))).toEqual([
      { gte: undefined, lt: 1000 },
      { gte: 1000, lt: 3000 },
      { gte: 3000, lt: 4000 },
      { gte: 4000, lt: 5000 },
      { gte: 5000, lt: undefined },
    ])
  })

  it('libelle chaque classe avec ses bornes', () => {
    const classes = buildCarteClasses([96.4, 762.23, 2870.64, 3420.15, 4215.76, 5310.42, 12480.3])

    // Intl sépare les milliers par une espace fine insécable.
    expect(classes.map((classe) => classe.label)).toEqual([
      '< 1 000',
      '1 000–3 000',
      '3 000–4 000',
      '4 000–5 000',
      '≥ 5 000',
    ])
  })

  it('va du plus clair au plus foncé', () => {
    const classes = buildCarteClasses([1, 20, 300, 4000, 50000])

    expect(classes[0]?.color).toBe('#e0e7ff')
    expect(classes.at(-1)?.color).toBe('#3730a3')
  })

  it('arrondit plus finement quand les valeurs sont serrées', () => {
    const classes = buildCarteClasses([52, 58, 61, 64, 66, 68, 71, 73, 76, 79, 84])

    expect(classes.map((classe) => classe.label)).toEqual([
      '< 61',
      '61–66',
      '66–71',
      '71–76',
      '≥ 76',
    ])
  })

  it('écarte les bornes qui laisseraient une classe vide', () => {
    const classes = buildCarteClasses([10, 10, 10, 10, 1000])

    expect(classes.map((classe) => classe.label)).toEqual(['< 200', '≥ 200'])
  })

  it('fait une seule classe quand toutes les valeurs sont égales', () => {
    const classes = buildCarteClasses([42, 42, 42])

    expect(classes).toEqual([{ gte: 42, label: '42', color: '#3730a3' }])
  })

  it('ne fait aucune classe sans valeur', () => {
    expect(buildCarteClasses([])).toEqual([])
  })
})
