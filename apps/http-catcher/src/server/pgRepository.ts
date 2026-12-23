import type { Pool } from 'pg'
import { z } from 'zod'

import type { CapturedRequestRepository } from '@/server/repository'
import type { CapturedRequest } from '@/shared/capturedRequest'

// Une seule table et pas de migrations : le schéma est idempotent, appliqué avant le premier accès.
const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS captured_request (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    received_at timestamptz NOT NULL DEFAULT now(),
    source text NOT NULL,
    method text NOT NULL,
    path text NOT NULL,
    query_string text NOT NULL,
    headers jsonb NOT NULL,
    body text,
    body_truncated boolean NOT NULL DEFAULT false
  );
  CREATE INDEX IF NOT EXISTS captured_request_source_id_idx
    ON captured_request (source, id DESC);
`

const COLUMNS = `
  id::text AS id, received_at, source, method, path, query_string, headers, body, body_truncated
`

const rowSchema = z.object({
  id: z.string(),
  received_at: z.date(),
  source: z.string(),
  method: z.string(),
  path: z.string(),
  query_string: z.string(),
  headers: z.record(z.string(), z.string()),
  body: z.string().nullable(),
  body_truncated: z.boolean(),
})

const sourceRowSchema = z.object({ source: z.string() })

const toCapturedRequest = (row: unknown): CapturedRequest => {
  const parsed = rowSchema.parse(row)
  return {
    id: parsed.id,
    receivedAt: parsed.received_at.toISOString(),
    source: parsed.source,
    method: parsed.method,
    path: parsed.path,
    queryString: parsed.query_string,
    headers: parsed.headers,
    body: parsed.body,
    bodyTruncated: parsed.body_truncated,
  }
}

export const createPgRepository = ({ pool }: { pool: Pool }): CapturedRequestRepository => {
  let schemaReady: Promise<unknown> | null = null

  const ensureSchema = async (): Promise<void> => {
    schemaReady ??= pool.query(SCHEMA_SQL)
    try {
      await schemaReady
    } catch (error) {
      // La base peut être lancée après le serveur : on retentera à l'appel suivant.
      schemaReady = null
      throw error
    }
  }

  return {
    insert: async (request) => {
      await ensureSchema()
      const result = await pool.query(
        `INSERT INTO captured_request
           (source, method, path, query_string, headers, body, body_truncated)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)
         RETURNING ${COLUMNS}`,
        [
          request.source,
          request.method,
          request.path,
          request.queryString,
          JSON.stringify(request.headers),
          request.body,
          request.bodyTruncated,
        ],
      )
      return toCapturedRequest(result.rows[0])
    },
    list: async ({ source, limit }) => {
      await ensureSchema()
      const result = await pool.query(
        `SELECT ${COLUMNS}
         FROM captured_request
         WHERE ($1::text IS NULL OR source = $1)
         ORDER BY captured_request.id DESC
         LIMIT $2`,
        [source ?? null, limit],
      )
      return result.rows.map(toCapturedRequest)
    },
    listSources: async () => {
      await ensureSchema()
      const result = await pool.query(
        'SELECT DISTINCT source FROM captured_request ORDER BY source',
      )
      return result.rows.map((row: unknown) => sourceRowSchema.parse(row).source)
    },
    deleteAll: async ({ source }) => {
      await ensureSchema()
      await pool.query('DELETE FROM captured_request WHERE ($1::text IS NULL OR source = $1)', [
        source ?? null,
      ])
    },
  }
}
