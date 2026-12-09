import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'
import { describe, expect, it } from 'vitest'

import { findJoinValue } from '@/components/widgets/carteFranceData'

const individu = ({
  id,
  metadata,
}: {
  id: string
  metadata: IndividuApiModel['metadata']
}): IndividuApiModel => ({
  id,
  nom: id,
  referentiel: 'REF-REG',
  parents: [],
  metadata,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

const INDIVIDUS = [
  individu({ id: 'REG-84', metadata: { codeInsee: '84' } }),
  individu({ id: 'REG-SANS-CODE', metadata: {} }),
]

describe('findJoinValue', () => {
  it("renvoie le code INSEE de l'individu affiché", () => {
    expect(findJoinValue({ individus: INDIVIDUS, individuId: 'REG-84' })).toBe('84')
  })

  it("ne renvoie rien pour un individu d'un autre référentiel", () => {
    expect(findJoinValue({ individus: INDIVIDUS, individuId: 'DEPT-01' })).toBeNull()
  })

  it('ne renvoie rien pour un individu sans code INSEE', () => {
    expect(findJoinValue({ individus: INDIVIDUS, individuId: 'REG-SANS-CODE' })).toBeNull()
  })

  it("ne renvoie rien hors d'une fiche, sans individu affiché", () => {
    expect(findJoinValue({ individus: INDIVIDUS, individuId: undefined })).toBeNull()
  })
})
