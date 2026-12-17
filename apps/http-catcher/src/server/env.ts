import { existsSync } from 'node:fs'

import { z } from 'zod'

const ENV_FILE = '.env'
const DEFAULT_DATABASE_URL = 'postgres://postgres:postgres@127.0.0.1:5436/postgres'

if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE)

const envSchema = z.object({
  DATABASE_URL: z.string().min(1).default(DEFAULT_DATABASE_URL),
})

export const serverEnv = envSchema.parse(process.env)
