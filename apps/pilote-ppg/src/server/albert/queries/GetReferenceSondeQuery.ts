import { $Enums } from "@prisma/client";
import {
  computeReferenceSonde,
  type ReferenceSonde,
} from "@/server/albert/domain/computeReferenceSonde";
import type { Inject } from "@/server/albert/module";

/**
 * Au moins sept mois de mesures. La marge compte : quand Albert est lent le jour
 * et normal la nuit, seules les nuits s'ajoutent, et elles repousseraient les
 * jours de référence hors d'une lecture plus courte.
 */
const MAX_MESURES = 10_000;

export class GetReferenceSondeQuery {
  constructor(
    private readonly deps: Inject<"prisma" | "gestionContenuRepository">,
  ) {}

  async run({ model }: { model: string }): Promise<ReferenceSonde> {
    const resetAt = await this.findLatestReset();
    const rows = await this.deps.prisma
      .getInstance()
      .mesure_sonde_albert.findMany({
        where: {
          model,
          status: $Enums.sonde_albert_status.NORMAL,
          created_at: resetAt ? { gte: resetAt } : undefined,
        },
        orderBy: { created_at: "desc" },
        take: MAX_MESURES,
        select: {
          created_at: true,
          duration_ms: true,
          failure_reason: true,
          reference_ms: true,
        },
      });

    return computeReferenceSonde({
      mesures: rows.map((row) => ({
        createdAt: row.created_at,
        durationMs: row.duration_ms,
        failureReason: row.failure_reason,
        referenceMs: row.reference_ms,
      })),
    });
  }

  private async findLatestReset(): Promise<Date | null> {
    const { NEXT_BD_SONDE_ALBERT_DEBUT_REFERENCE: resetAt } =
      await this.deps.gestionContenuRepository.recupererMapVariableContenuParListeDeNom(
        ["NEXT_BD_SONDE_ALBERT_DEBUT_REFERENCE"],
      );
    return resetAt ? new Date(resetAt) : null;
  }
}
