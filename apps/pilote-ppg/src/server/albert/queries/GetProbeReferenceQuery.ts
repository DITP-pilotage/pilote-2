import { Prisma } from "@prisma/client";
import type { Inject } from "@/server/albert/module";
import { SLOWNESS_RATIO } from "@/server/albert/domain/probeStatus";
import {
  MIN_REFERENCE_DAYS,
  REFERENCE_DAYS,
} from "@/shared/albert/probeReference";

/** La durée habituelle de la réponse à la sonde. */
export type ProbeReference = {
  /** Arrondie à la milliseconde ; null sous MIN_REFERENCE_DAYS. */
  medianMs: number | null;
  days: number;
  /** Premier jour compté, AAAA-MM-JJ, heure de Paris. */
  since: string | null;
};

type Row = {
  median_ms: number | null;
  days: number;
  since: string | null;
};

/**
 * La médiane des mesures normales prises en semaine, de 8 h à 19 h, heure de
 * Paris (l'API est plus rapide la nuit). Elle porte sur les derniers jours
 * *mesurés*, pas sur des jours calendaires : une longue perturbation n'entre
 * pas dans la référence et ne la fait pas disparaître non plus.
 */
export class GetProbeReferenceQuery {
  constructor(private readonly deps: Inject<"prisma">) {}

  async run({ model }: { model: string }): Promise<ProbeReference> {
    const [row] = await this.deps.prisma.getInstance().$queryRaw<Row[]>(
      Prisma.sql`
        WITH usable AS (
          SELECT
            duration_ms,
            created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris' AS paris_time
          FROM llm_probes
          WHERE model = ${model}
            AND failure_reason IS NULL
            AND status = 'NORMAL'
            AND (reference_ms IS NULL OR duration_ms <= ${SLOWNESS_RATIO}::int * reference_ms)
        ),
        ranked AS (
          SELECT
            duration_ms,
            paris_time::date AS day,
            dense_rank() OVER (ORDER BY paris_time::date DESC) AS day_rank
          FROM usable
          WHERE extract(isodow FROM paris_time) <= 5
            AND extract(hour FROM paris_time) BETWEEN 8 AND 18
        )
        SELECT
          percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms) AS median_ms,
          COUNT(DISTINCT day)::int AS days,
          to_char(MIN(day), 'YYYY-MM-DD') AS since
        FROM ranked
        WHERE day_rank <= ${REFERENCE_DAYS}::int
      `,
    );

    return {
      medianMs:
        row.median_ms !== null && row.days >= MIN_REFERENCE_DAYS
          ? Math.round(row.median_ms)
          : null,
      days: row.days,
      since: row.since,
    };
  }
}
