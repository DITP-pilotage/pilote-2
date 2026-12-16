import {
  $Enums,
  type mesure_sonde_albert as MesureSondeModel,
} from "@prisma/client";
import type { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import type { MesureSonde } from "@/server/albert/domain/MesureSonde";
import type { MesureSondeRepository } from "@/server/albert/domain/MesureSondeRepository";

const toDomain = (row: MesureSondeModel): MesureSonde => ({
  createdAt: row.created_at,
  model: row.model,
  durationMs: row.duration_ms,
  timeToFirstOutputMs: row.time_to_first_output_ms,
  outputTokens: row.output_tokens,
  failureReason: row.failure_reason,
  referenceMs: row.reference_ms,
  status: row.status,
});

export class PrismaMesureSondeRepository implements MesureSondeRepository {
  private readonly prisma: PrismaPilote;

  constructor({ prisma }: { prisma: PrismaPilote }) {
    this.prisma = prisma;
  }

  async save(mesure: MesureSonde): Promise<void> {
    await this.prisma.getInstance().mesure_sonde_albert.create({
      data: {
        created_at: mesure.createdAt,
        model: mesure.model,
        duration_ms: mesure.durationMs,
        time_to_first_output_ms: mesure.timeToFirstOutputMs,
        output_tokens: mesure.outputTokens,
        failure_reason: mesure.failureReason,
        reference_ms: mesure.referenceMs,
        status: mesure.status,
      },
    });
  }

  async findLatest(): Promise<MesureSonde | null> {
    const row = await this.prisma.getInstance().mesure_sonde_albert.findFirst({
      orderBy: { created_at: "desc" },
    });
    return row && toDomain(row);
  }

  async findLatestNormal(): Promise<MesureSonde | null> {
    const row = await this.prisma.getInstance().mesure_sonde_albert.findFirst({
      where: { status: $Enums.sonde_albert_status.NORMAL },
      orderBy: { created_at: "desc" },
    });
    return row && toDomain(row);
  }
}
