import type { Pool } from 'pg'
import { z } from 'zod'

import type { CapturedRequestRepository } from '@/server/repository'
import { buildRequestIndex, type RequestIndex } from '@/server/requestIndex'
import type { CapturedRequest } from '@/shared/capturedRequest'
import { DUPLICATE_WINDOW_MS, MAX_STAT_ROWS } from '@/shared/limits'
import { REQUEST_KINDS, type StatRow } from '@/shared/stats'

// Une seule table et pas de migrations : le schéma est idempotent, appliqué avant le premier
// accès. Les colonnes d'index (type, catégorie, action, empreinte) sont arrivées après la
// table : elles s'ajoutent par `ADD COLUMN IF NOT EXISTS`, et `backfillIndex` remplit les
// lignes captées avant elles.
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
  ALTER TABLE captured_request
    ADD COLUMN IF NOT EXISTS kind text,
    ADD COLUMN IF NOT EXISTS event_category text,
    ADD COLUMN IF NOT EXISTS event_action text,
    ADD COLUMN IF NOT EXISTS fingerprint text,
    ADD COLUMN IF NOT EXISTS duplicate_of bigint;
  CREATE INDEX IF NOT EXISTS captured_request_source_id_idx
    ON captured_request (source, id DESC);
  CREATE INDEX IF NOT EXISTS captured_request_received_at_idx
    ON captured_request (received_at);
  CREATE INDEX IF NOT EXISTS captured_request_fingerprint_id_idx
    ON captured_request (fingerprint, id DESC);
`

const COLUMNS = `
  id::text AS id, received_at, source, method, path, query_string, headers, body, body_truncated,
  duplicate_of::text AS duplicate_of
`

const BACKFILL_BATCH_SIZE = 500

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
  duplicate_of: z.string().nullable(),
})

const statRowSchema = z.object({
  received_at: z.date(),
  source: z.string(),
  kind: z.enum(REQUEST_KINDS),
  event_category: z.string().nullable(),
  event_action: z.string().nullable(),
  is_duplicate: z.boolean(),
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
    duplicateOf: parsed.duplicate_of,
  }
}

const toStatRow = (row: unknown): StatRow => {
  const parsed = statRowSchema.parse(row)
  return {
    receivedAt: parsed.received_at.toISOString(),
    source: parsed.source,
    kind: parsed.kind,
    category: parsed.event_category,
    action: parsed.event_action,
    isDuplicate: parsed.is_duplicate,
  }
}

const indexValuesOf = (index: RequestIndex): Array<string | null> => [
  index.kind,
  index.category,
  index.action,
  index.fingerprint,
]

export const createPgRepository = ({ pool }: { pool: Pool }): CapturedRequestRepository => {
  let schemaReady: Promise<unknown> | null = null

  // Les lignes captées avant les colonnes d'index n'ont pas de type : on le calcule une fois.
  // Leur doublon éventuel n'est pas recherché après coup.
  const backfillIndex = async (): Promise<void> => {
    let remaining = true
    while (remaining) {
      const result = await pool.query(
        `SELECT ${COLUMNS} FROM captured_request WHERE kind IS NULL ORDER BY id LIMIT $1`,
        [BACKFILL_BATCH_SIZE],
      )
      for (const row of result.rows) {
        const request = toCapturedRequest(row)
        await pool.query(
          `UPDATE captured_request
           SET kind = $2, event_category = $3, event_action = $4, fingerprint = $5
           WHERE id = $1`,
          [request.id, ...indexValuesOf(buildRequestIndex(request))],
        )
      }
      remaining = result.rows.length === BACKFILL_BATCH_SIZE
    }
  }

  const applySchema = async (): Promise<void> => {
    await pool.query(SCHEMA_SQL)
    await backfillIndex()
  }

  const ensureSchema = async (): Promise<void> => {
    schemaReady ??= applySchema()
    try {
      await schemaReady
    } catch (error) {
      // La base peut être lancée après le serveur : on retentera à l'appel suivant.
      schemaReady = null
      throw error
    }
  }

  return {
    insert: async ({ index, ...request }) => {
      await ensureSchema()
      const result = await pool.query(
        `INSERT INTO captured_request
           (source, method, path, query_string, headers, body, body_truncated,
            kind, event_category, event_action, fingerprint, duplicate_of)
         VALUES (
           $1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11,
           (SELECT twin.id
            FROM captured_request AS twin
            WHERE twin.fingerprint = $11
              AND twin.received_at >= now() - make_interval(secs => $12::double precision)
            ORDER BY twin.id DESC
            LIMIT 1)
         )
         RETURNING ${COLUMNS}`,
        [
          request.source,
          request.method,
          request.path,
          request.queryString,
          JSON.stringify(request.headers),
          request.body,
          request.bodyTruncated,
          ...indexValuesOf(index),
          DUPLICATE_WINDOW_MS / 1000,
        ],
      )
      return toCapturedRequest(result.rows[0])
    },
    list: async ({ source, category, action, from, to, limit }) => {
      await ensureSchema()
      const result = await pool.query(
        `SELECT ${COLUMNS}
         FROM captured_request
         WHERE ($1::text IS NULL OR source = $1)
           AND ($2::text IS NULL OR event_category = $2)
           AND ($3::text IS NULL OR event_action = $3)
           AND ($4::timestamptz IS NULL OR received_at >= $4)
           AND ($5::timestamptz IS NULL OR received_at < $5)
         ORDER BY captured_request.id DESC
         LIMIT $6`,
        [source ?? null, category ?? null, action ?? null, from ?? null, to ?? null, limit],
      )
      return result.rows.map(toCapturedRequest)
    },
    listStatRows: async ({ source, since }) => {
      await ensureSchema()
      // Une ligne de plus que le plafond : sa présence dit que la fenêtre le dépasse.
      const result = await pool.query(
        `SELECT received_at, source, kind, event_category, event_action,
                duplicate_of IS NOT NULL AS is_duplicate
         FROM captured_request
         WHERE received_at >= $1::timestamptz
           AND ($2::text IS NULL OR source = $2)
         ORDER BY id DESC
         LIMIT $3`,
        [since, source ?? null, MAX_STAT_ROWS + 1],
      )
      return {
        rows: result.rows.slice(0, MAX_STAT_ROWS).map(toStatRow),
        truncated: result.rows.length > MAX_STAT_ROWS,
      }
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
