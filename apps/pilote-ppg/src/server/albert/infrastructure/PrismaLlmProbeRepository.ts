import { $Enums, type llm_probes as LlmProbeModel } from "@prisma/client";
import type { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import type { LlmProbe } from "@/server/albert/domain/LlmProbe";
import type { LlmProbeRepository } from "@/server/albert/domain/LlmProbeRepository";

const toDomain = (row: LlmProbeModel): LlmProbe => ({
  createdAt: row.created_at,
  model: row.model,
  durationMs: row.duration_ms,
  timeToFirstOutputMs: row.time_to_first_output_ms,
  outputTokens: row.output_tokens,
  failureReason: row.failure_reason,
  referenceMs: row.reference_ms,
  status: row.status,
});

export class PrismaLlmProbeRepository implements LlmProbeRepository {
  private readonly prisma: PrismaPilote;

  constructor({ prisma }: { prisma: PrismaPilote }) {
    this.prisma = prisma;
  }

  async save(probe: LlmProbe): Promise<void> {
    await this.prisma.getInstance().llm_probes.create({
      data: {
        created_at: probe.createdAt,
        model: probe.model,
        duration_ms: probe.durationMs,
        time_to_first_output_ms: probe.timeToFirstOutputMs,
        output_tokens: probe.outputTokens,
        failure_reason: probe.failureReason,
        reference_ms: probe.referenceMs,
        status: probe.status,
      },
    });
  }

  async findLatest(): Promise<LlmProbe | null> {
    const row = await this.prisma.getInstance().llm_probes.findFirst({
      orderBy: { created_at: "desc" },
    });
    return row && toDomain(row);
  }

  async findLatestNormal(): Promise<LlmProbe | null> {
    const row = await this.prisma.getInstance().llm_probes.findFirst({
      where: { status: $Enums.llm_probe_status.NORMAL },
      orderBy: { created_at: "desc" },
    });
    return row && toDomain(row);
  }
}
