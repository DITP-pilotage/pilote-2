import { describe, expect, it } from 'vitest'

import { situationSummary } from '@/lib/situationSummary'

describe.concurrent('situationSummary', () => {
  it('dit combien d’indicateurs sont concernés et combien sont sans données', () => {
    expect(situationSummary({ total: 20, scopeTotal: 25, hasSelection: false })).toBe(
      'À l’agrégat de référence, 20 indicateurs sont concernés par l’indice de confiance. ' +
        'Les 5 restants sont sans données.',
    )
  })

  it('accorde au singulier', () => {
    expect(situationSummary({ total: 1, scopeTotal: 2, hasSelection: false })).toBe(
      'À l’agrégat de référence, 1 indicateur est concerné par l’indice de confiance. ' +
        'L’indicateur restant est sans données.',
    )
  })

  it('parle du périmètre sélectionné et tait les données manquantes quand il n’y en a pas', () => {
    expect(situationSummary({ total: 12, scopeTotal: 12, hasSelection: true })).toBe(
      'Sur le périmètre sélectionné, 12 indicateurs sont concernés par l’indice de confiance.',
    )
  })

  it('ne dit rien quand le périmètre ne compte aucun indicateur', () => {
    expect(situationSummary({ total: 0, scopeTotal: 0, hasSelection: true })).toBeNull()
  })
})
