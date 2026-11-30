import { Prisma } from "@prisma/client";
import type { Inject } from "@/server/albert/module";

/** Le coût médian des tours d'une journée (heure de Paris). */
export type DailyTurnCost = {
  /** Au format AAAA-MM-JJ. */
  day: string;
  turns: number;
  medianDurationMs: number | null;
  medianTimeToFirstOutputMs: number | null;
  /** La vitesse de l'API : temps d'attente du modèle par token écrit. */
  medianMsPerOutputToken: number | null;
  medianStepCount: number | null;
  medianInputTokens: number | null;
};

type Row = {
  day: string;
  turns: number;
  median_duration_ms: number | null;
  median_time_to_first_output_ms: number | null;
  median_ms_per_output_token: number | null;
  median_step_count: number | null;
  median_input_tokens: number | null;
};

/**
 * Le coût des tours de l'assistant, jour par jour, du plus récent au plus
 * ancien (PIL-2084). Seuls comptent les tours dont le coût est enregistré :
 * ceux d'avant la migration n'ont pas ces colonnes.
 */
export class GetDailyTurnCostsQuery {
  constructor(private readonly deps: Inject<"prisma">) {}

  async run({ days }: { days: number }): Promise<DailyTurnCost[]> {
    const rows = await this.deps.prisma.getInstance().$queryRaw<Row[]>(
      Prisma.sql`
        SELECT
          to_char(
            (created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::date,
            'YYYY-MM-DD'
          ) AS day,
          COUNT(*)::int AS turns,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms)
            AS median_duration_ms,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY time_to_first_output_ms)
            AS median_time_to_first_output_ms,
          percentile_cont(0.5) WITHIN GROUP (
            ORDER BY model_response_ms::float / NULLIF(total_output_tokens, 0)
          ) AS median_ms_per_output_token,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY step_count)
            AS median_step_count,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY total_input_tokens)
            AS median_input_tokens
        FROM llm_calls
        WHERE step_count IS NOT NULL
          AND created_at >= (now() AT TIME ZONE 'UTC') - make_interval(days => ${days}::int)
        GROUP BY 1
        ORDER BY 1 DESC
      `,
    );

    return rows.map((row) => ({
      day: row.day,
      turns: row.turns,
      medianDurationMs: row.median_duration_ms,
      medianTimeToFirstOutputMs: row.median_time_to_first_output_ms,
      medianMsPerOutputToken: row.median_ms_per_output_token,
      medianStepCount: row.median_step_count,
      medianInputTokens: row.median_input_tokens,
    }));
  }
}
