import { Pool } from 'pg'

import { type Broadcaster, createBroadcaster } from '@/server/broadcaster'
import { createApp } from '@/server/createApp'
import { serverEnv } from '@/server/env'
import { createPgRepository } from '@/server/pgRepository'

type Runtime = { pool: Pool; broadcaster: Broadcaster }

declare global {
  var httpCatcherRuntime: Runtime | undefined
}

const createRuntime = (): Runtime => {
  const pool = new Pool({ connectionString: serverEnv.DATABASE_URL })
  // Sans écouteur, une connexion inactive qui tombe (base arrêtée) ferait tomber le serveur de dev.
  pool.on('error', (error) => {
    console.error('[http-catcher] connexion Postgres perdue', error)
  })
  return { pool, broadcaster: createBroadcaster() }
}

// Le serveur de dev recharge ce module à chaque modification d'un fichier serveur. Gardés sur
// `globalThis`, le pool et le diffuseur survivent au rechargement : pas de nouveau pool à
// chaque sauvegarde, et les écrans ouverts restent abonnés.
const runtime = (globalThis.httpCatcherRuntime ??= createRuntime())

export const app = createApp({
  repository: createPgRepository({ pool: runtime.pool }),
  broadcaster: runtime.broadcaster,
})
