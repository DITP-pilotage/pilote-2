import { existsSync } from 'node:fs'

import { z } from 'zod'

const ENV_FILE = '.env'
const DEFAULT_DATABASE_URL = 'postgres://postgres:postgres@127.0.0.1:5436/postgres'

// Un nom propre au module, pas `DATABASE_URL` : pilote-ppg et kpilote-api lisent cette
// variable, et un export resté dans le shell enverrait le catcher écrire dans leur base.
const envSchema = z.object({
  HTTP_CATCHER_DATABASE_URL: z.string().min(1).default(DEFAULT_DATABASE_URL),
})

export const parseServerEnv = (
  source: Record<string, string | undefined>,
): { databaseUrl: string } => ({
  databaseUrl: envSchema.parse(source).HTTP_CATCHER_DATABASE_URL,
})

if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE)

export const serverEnv = parseServerEnv(process.env)
