import { describe, expect, it } from 'vitest'

import {
  countIndividusAvecValeur,
  formatNombreIndividus,
} from '@/components/indicateurs/individusAvecValeur'

const contribution = (individu: string) => ({
  individu,
  valeur: 10,
  date: '2025-12-01',
  source: 'saisie' as const,
})

const remarquables = {
  items: [
    {
      referentiel: 'REF-DEPT',
      min: 10,
      max: 10,
      mediane: 10,
      contributions: [contribution('DEPT-01'), contribution('DEPT-02')],
    },
    {
      referentiel: 'REF-REG',
      min: 10,
      max: 10,
      mediane: 10,
      contributions: [contribution('REG-84')],
    },
  ],
}

describe('countIndividusAvecValeur', () => {
  it('compte les individus du référentiel qui ont une valeur', () => {
    expect(countIndividusAvecValeur({ remarquables, referentielId: 'REF-DEPT' })).toBe(2)
  })

  it('vaut zéro pour un référentiel absent de la réponse', () => {
    expect(countIndividusAvecValeur({ remarquables, referentielId: 'REF-NAT' })).toBe(0)
  })
})

describe('formatNombreIndividus', () => {
  it('accorde « individu » au nombre', () => {
    expect(formatNombreIndividus(1)).toBe('1 individu')
    expect(formatNombreIndividus(13)).toBe('13 individus')
  })
})
