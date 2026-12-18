import { $Enums } from "@prisma/client";
import { DEFAULT_MODEL } from "@/server/albert/Albert";
import type { ReferenceSonde } from "@/server/albert/domain/computeReferenceSonde";
import type { MesureSonde } from "@/server/albert/domain/MesureSonde";
import type { Inject } from "@/server/albert/module";

/** Ce que le panel administrateur affiche de la sonde. */
export type SondeStatus = {
  status: $Enums.sonde_albert_status;
  perturbationStartedAt: Date | null;
  latest: Pick<
    MesureSonde,
    "createdAt" | "durationMs" | "failureReason"
  > | null;
  reference: ReferenceSonde;
};

export class GetSondeStatusQuery {
  constructor(
    private readonly deps: Inject<
      "mesureSondeRepository" | "getReferenceSondeQuery"
    >,
  ) {}

  async run(): Promise<SondeStatus> {
    const { mesureSondeRepository, getReferenceSondeQuery } = this.deps;
    const latest = await mesureSondeRepository.findLatest();
    const reference = await getReferenceSondeQuery.run({
      model: DEFAULT_MODEL,
    });
    const status = latest?.status ?? $Enums.sonde_albert_status.NORMAL;
    const firstAbnormal =
      status === $Enums.sonde_albert_status.PERTURBE
        ? await mesureSondeRepository.findLatestNormal()
        : null;

    return {
      status,
      perturbationStartedAt: firstAbnormal?.createdAt ?? null,
      latest: latest && {
        createdAt: latest.createdAt,
        durationMs: latest.durationMs,
        failureReason: latest.failureReason,
      },
      reference,
    };
  }
}
