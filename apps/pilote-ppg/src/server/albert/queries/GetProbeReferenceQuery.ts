import { $Enums } from "@prisma/client";
import {
  computeProbeReference,
  type ProbeReference,
} from "@/server/albert/domain/computeProbeReference";
import type { Inject } from "@/server/albert/module";

/**
 * Au moins sept mois de mesures. La marge compte : quand Albert est lent le jour
 * et normal la nuit, seules les nuits s'ajoutent, et elles repousseraient les
 * jours de référence hors d'une lecture plus courte.
 */
const MAX_PROBES = 10_000;

export class GetProbeReferenceQuery {
  constructor(private readonly deps: Inject<"prisma">) {}

  async run({ model }: { model: string }): Promise<ProbeReference> {
    const rows = await this.deps.prisma.getInstance().llm_probes.findMany({
      where: { model, status: $Enums.llm_probe_status.NORMAL },
      orderBy: { created_at: "desc" },
      take: MAX_PROBES,
      select: {
        created_at: true,
        duration_ms: true,
        failure_reason: true,
        reference_ms: true,
      },
    });

    return computeProbeReference({
      probes: rows.map((row) => ({
        createdAt: row.created_at,
        durationMs: row.duration_ms,
        failureReason: row.failure_reason,
        referenceMs: row.reference_ms,
      })),
    });
  }
}
