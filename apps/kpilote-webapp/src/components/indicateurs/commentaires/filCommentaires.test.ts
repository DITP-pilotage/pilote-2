import { describe, expect, it } from 'vitest'

import { buildFilCommentaires } from '@/components/indicateurs/commentaires/filCommentaires'
import { buildCommentaire } from '@/tests/factories/api'

const ancienCommentaire = buildCommentaire({
  id: '0192d4a0-0000-7000-8000-000000000001',
  type: 'DEFAUT',
})
const confiance = buildCommentaire({
  id: '0192d4a0-0000-7000-8000-000000000002',
  type: 'CONFIANCE',
})
const recentCommentaire = buildCommentaire({
  id: '0192d4a0-0000-7000-8000-000000000003',
  type: 'DEFAUT',
})

describe('buildFilCommentaires', () => {
  it('mêle les deux types, du plus récent au plus ancien', () => {
    const fil = buildFilCommentaires({
      publies: [ancienCommentaire, recentCommentaire, confiance],
      filtre: 'TOUS',
    })

    expect(fil).toEqual([recentCommentaire, confiance, ancienCommentaire])
  })

  it('ne garde que le type filtré', () => {
    const fil = buildFilCommentaires({
      publies: [ancienCommentaire, recentCommentaire, confiance],
      filtre: 'CONFIANCE',
    })

    expect(fil).toEqual([confiance])
  })
})
