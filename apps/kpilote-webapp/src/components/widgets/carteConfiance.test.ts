import { describe, expect, it } from 'vitest'

import {
  buildIndividusCategories,
  CARTE_CONFIANCE_CLASSES,
  formatValeurConfiance,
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

describe('CARTE_CONFIANCE_CLASSES', () => {
  it('donne une classe par catégorie, du plus dégradé au non renseigné', () => {
    expect(CARTE_CONFIANCE_CLASSES.map(({ value, label }) => ({ value, label }))).toEqual([
      { value: 0, label: 'Objectifs compromis' },
      { value: 1, label: 'Appuis nécessaires' },
      { value: 2, label: 'Objectifs atteignables' },
      { value: 3, label: 'Objectifs sécurisés' },
      { value: 4, label: 'Non renseigné' },
    ])
  })
})

describe('formatValeurConfiance', () => {
  it("relit le libellé d'une catégorie depuis son rang", () => {
    expect(formatValeurConfiance(valeurOfCategorie('APPUIS_NECESSAIRE'))).toBe('Appuis nécessaires')
  })
})
