import { parseServerEnv } from '@/server/env'

const DEFAULT_DATABASE_URL = 'postgres://postgres:postgres@127.0.0.1:5436/postgres'

describe('parseServerEnv', () => {
  it('vise la base du module par défaut', () => {
    expect(parseServerEnv({})).toEqual({ databaseUrl: DEFAULT_DATABASE_URL })
  })

  it('lit HTTP_CATCHER_DATABASE_URL', () => {
    const env = { HTTP_CATCHER_DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:6000/catcher' }

    expect(parseServerEnv(env)).toEqual({
      databaseUrl: 'postgres://postgres:postgres@127.0.0.1:6000/catcher',
    })
  })

  it("ignore un DATABASE_URL ambiant, qui désigne la base d'une autre app", () => {
    const env = { DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:5434/postgres' }

    expect(parseServerEnv(env)).toEqual({ databaseUrl: DEFAULT_DATABASE_URL })
  })
})
