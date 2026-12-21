import { createInMemoryRepository, type NewCapturedRequest } from '@/server/repository'
import { buildRequestIndex } from '@/server/requestIndex'

const NO_FILTER = {
  source: undefined,
  category: undefined,
  action: undefined,
  from: undefined,
  to: undefined,
  limit: 100,
}

const buildNewRequest = ({
  source = 'ppg',
  queryString = 'rec=1&e_c=assistant_ia&e_a=ouvrir&e_n=bouton',
}: {
  source?: string
  queryString?: string
} = {}): NewCapturedRequest => {
  const request = {
    source,
    method: 'POST',
    path: '/matomo.php',
    queryString,
    headers: {},
    body: null,
    bodyTruncated: false,
  }
  return { ...request, index: buildRequestIndex(request) }
}

const setupAt = (startIso: string) => {
  let now = new Date(startIso)
  const repository = createInMemoryRepository({ now: () => now })
  return {
    repository,
    advanceMs: (milliseconds: number): void => {
      now = new Date(now.getTime() + milliseconds)
    },
  }
}

describe('dépôt en mémoire', () => {
  it('marque doublon un envoi identique reçu dans la seconde', async () => {
    const { repository, advanceMs } = setupAt('2026-12-21T12:00:00.000Z')

    const first = await repository.insert(buildNewRequest())
    advanceMs(1000)
    const second = await repository.insert(buildNewRequest())

    expect(first.duplicateOf).toBeNull()
    expect(second.duplicateOf).toBe(first.id)
  })

  it("ne marque pas un envoi identique reçu plus d'une seconde après", async () => {
    const { repository, advanceMs } = setupAt('2026-12-21T12:00:00.000Z')

    await repository.insert(buildNewRequest())
    advanceMs(1001)
    const second = await repository.insert(buildNewRequest())

    expect(second.duplicateOf).toBeNull()
  })

  it('ne marque pas un envoi différent', async () => {
    const { repository } = setupAt('2026-12-21T12:00:00.000Z')

    await repository.insert(buildNewRequest())
    const other = await repository.insert(buildNewRequest({ queryString: 'rec=1' }))

    expect(other.duplicateOf).toBeNull()
  })

  it('rattache un troisième envoi au jumeau le plus récent', async () => {
    const { repository, advanceMs } = setupAt('2026-12-21T12:00:00.000Z')

    await repository.insert(buildNewRequest())
    advanceMs(800)
    const second = await repository.insert(buildNewRequest())
    advanceMs(800)
    const third = await repository.insert(buildNewRequest())

    expect(third.duplicateOf).toBe(second.id)
  })

  it('filtre la liste par catégorie et action', async () => {
    const { repository } = setupAt('2026-12-21T12:00:00.000Z')
    await repository.insert(buildNewRequest())
    await repository.insert(buildNewRequest({ queryString: 'rec=1&e_c=assistant_ia&e_a=fermer' }))
    await repository.insert(buildNewRequest({ queryString: 'rec=1&e_c=indicateur&e_a=ouvrir' }))

    const requests = await repository.list({
      ...NO_FILTER,
      category: 'assistant_ia',
      action: 'ouvrir',
    })

    expect(requests.map((request) => request.queryString)).toEqual([
      'rec=1&e_c=assistant_ia&e_a=ouvrir&e_n=bouton',
    ])
  })

  it('filtre la liste par intervalle, début compris et fin exclue', async () => {
    const { repository, advanceMs } = setupAt('2026-12-21T12:00:00.000Z')
    await repository.insert(buildNewRequest({ queryString: 'n=1' }))
    advanceMs(5000)
    await repository.insert(buildNewRequest({ queryString: 'n=2' }))
    advanceMs(5000)
    await repository.insert(buildNewRequest({ queryString: 'n=3' }))

    const requests = await repository.list({
      ...NO_FILTER,
      from: '2026-12-21T12:00:05.000Z',
      to: '2026-12-21T12:00:10.000Z',
    })

    expect(requests.map((request) => request.queryString)).toEqual(['n=2'])
  })

  it("rend l'index des requêtes reçues depuis une date, par source", async () => {
    const { repository, advanceMs } = setupAt('2026-12-21T12:00:00.000Z')
    await repository.insert(buildNewRequest())
    advanceMs(5000)
    await repository.insert(buildNewRequest({ source: 'kpilote' }))
    await repository.insert(buildNewRequest({ queryString: 'rec=1' }))
    await repository.insert(buildNewRequest({ queryString: 'rec=1' }))

    const stats = await repository.listStatRows({
      source: 'ppg',
      since: '2026-12-21T12:00:05.000Z',
    })

    expect(stats).toEqual({
      truncated: false,
      rows: [
        {
          receivedAt: '2026-12-21T12:00:05.000Z',
          source: 'ppg',
          kind: 'matomo-page-view',
          category: null,
          action: null,
          isDuplicate: true,
        },
        {
          receivedAt: '2026-12-21T12:00:05.000Z',
          source: 'ppg',
          kind: 'matomo-page-view',
          category: null,
          action: null,
          isDuplicate: false,
        },
      ],
    })
  })
})
