import { describe, expect, it } from 'vitest'

import {
  buildCarteConfianceClasses,
  buildCompteursConfiance,
  buildIndividusCategories,
  formatValeurConfiance,
  sortIndividusCategories,
  valeurOfCategorie,
} from '@/components/widgets/carteConfiance'
import { buildIndividu } from '@/tests/factories/api'

describe('buildIndividusCategories', () => {
  it('garde les individus sans niveau, en « Non renseigné »', () => {
    const bretagne = buildIndividu({ id: 'REG-53', nom: 'Bretagne' })
    const normandie = buildIndividu({ id: 'REG-28', nom: 'Normandie' })

    const categories = buildIndividusCategories({
      individus: [bretagne, normandie],
      niveaux: [{ individu: 'REG-53', indice: 'OBJECTIF_COMPROMIS' }],
    })

    expect(categories).toEqual([
      { individu: bretagne, categorie: 'OBJECTIF_COMPROMIS' },
      { individu: normandie, categorie: 'NON_RENSEIGNE' },
    ])
  })
})

describe('buildCarteConfianceClasses', () => {
  it('donne une classe par catégorie, du plus dégradé au non renseigné, teinte du thème', () => {
    const classes = buildCarteConfianceClasses({ readColor: (token) => token })

    expect(classes).toEqual([
      { value: 0, label: 'Objectifs compromis', color: '--color-confiance-objectif-compromis' },
      { value: 1, label: 'Appuis nécessaires', color: '--color-confiance-appuis-necessaires' },
      {
        value: 2,
        label: 'Objectifs atteignables',
        color: '--color-confiance-objectif-atteignable',
      },
      { value: 3, label: 'Objectifs sécurisés', color: '--color-confiance-objectif-securise' },
      { value: 4, label: 'Non renseigné', color: '--color-confiance-non-renseigne' },
    ])
  })
})

describe('formatValeurConfiance', () => {
  it("relit le libellé d'une catégorie depuis son rang", () => {
    expect(formatValeurConfiance(valeurOfCategorie('APPUIS_NECESSAIRE'))).toBe('Appuis nécessaires')
  })
})

describe('buildCompteursConfiance', () => {
  it('compte les individus de chaque catégorie, zéro compris', () => {
    const individus = [
      buildIndividu({ id: 'REG-53' }),
      buildIndividu({ id: 'REG-28' }),
      buildIndividu({ id: 'REG-76' }),
    ]
    const categories = buildIndividusCategories({
      individus,
      niveaux: [
        { individu: 'REG-53', indice: 'OBJECTIF_COMPROMIS' },
        { individu: 'REG-28', indice: 'OBJECTIF_COMPROMIS' },
      ],
    })

    expect(buildCompteursConfiance(categories)).toEqual([
      { categorie: 'OBJECTIF_COMPROMIS', count: 2 },
      { categorie: 'APPUIS_NECESSAIRE', count: 0 },
      { categorie: 'OBJECTIF_ATTEIGNABLE', count: 0 },
      { categorie: 'OBJECTIF_SECURISE', count: 0 },
      { categorie: 'NON_RENSEIGNE', count: 1 },
    ])
  })
})

describe('sortIndividusCategories', () => {
  const occitanie = buildIndividu({ id: 'REG-76', nom: 'Occitanie' })
  const bretagne = buildIndividu({ id: 'REG-53', nom: 'Bretagne' })
  const normandie = buildIndividu({ id: 'REG-28', nom: 'Normandie' })
  const ile = buildIndividu({ id: 'REG-11', nom: 'Île-de-France' })
  const individusCategories = [
    { individu: occitanie, categorie: 'NON_RENSEIGNE' },
    { individu: normandie, categorie: 'OBJECTIF_SECURISE' },
    { individu: ile, categorie: 'OBJECTIF_COMPROMIS' },
    { individu: bretagne, categorie: 'OBJECTIF_SECURISE' },
  ] as const

  it('range par niveau, du plus dégradé au non renseigné, puis par nom', () => {
    const tries = sortIndividusCategories({ individusCategories, tri: 'niveau' })

    expect(tries.map(({ individu }) => individu.nom)).toEqual([
      'Île-de-France',
      'Bretagne',
      'Normandie',
      'Occitanie',
    ])
  })

  it('range par nom, en français', () => {
    const tries = sortIndividusCategories({ individusCategories, tri: 'nom' })

    expect(tries.map(({ individu }) => individu.nom)).toEqual([
      'Bretagne',
      'Île-de-France',
      'Normandie',
      'Occitanie',
    ])
  })
})
