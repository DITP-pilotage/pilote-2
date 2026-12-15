import { $Enums } from "@prisma/client";
import { DEFAULT_MODEL } from "@/server/albert/Albert";
import type { MesureSonde } from "@/server/albert/domain/MesureSonde";
import { nextStatus } from "@/server/albert/domain/sondeStatus";
import { statusChangeMessage } from "@/server/albert/domain/statusChangeMessage";
import type { Inject } from "@/server/albert/module";

/**
 * Mesure Albert et en déduit son état (PIL-2122).
 */
export class RunSondeAlbertUseCase {
  constructor(
    private readonly deps: Inject<
      | "sondeAlbert"
      | "mesureSondeRepository"
      | "getReferenceSondeQuery"
      | "recupererToutesLesVariablesContenuUseCase"
    >,
  ) {}

  async execute({ now = new Date() }: { now?: Date } = {}): Promise<{
    mesure: MesureSonde;
    /** À envoyer à l'équipe ; null tant que l'état ne change pas. */
    message: string | null;
  }> {
    const { sondeAlbert, mesureSondeRepository, getReferenceSondeQuery } =
      this.deps;

    const mesureBrute = await sondeAlbert.measure();
    const previous = await mesureSondeRepository.findLatest();
    const { medianMs: referenceMs } = await getReferenceSondeQuery.run({
      model: DEFAULT_MODEL,
    });
    const mesure: MesureSonde = {
      ...mesureBrute,
      createdAt: now,
      referenceMs,
      status: nextStatus({ previous, mesureBrute, referenceMs, now }),
    };

    const previousStatus =
      previous?.status ?? $Enums.sonde_albert_status.NORMAL;
    if (mesure.status === previousStatus) {
      await mesureSondeRepository.save(mesure);
      return { mesure, message: null };
    }

    // Lu avant l'enregistrement : une mesure de retour à la normale prendrait
    // sinon la place de la première mesure anormale.
    const firstAbnormal = await mesureSondeRepository.findLatestNormal();
    const { NEXT_PUBLIC_FF_BANDEAU_ALBERT_PERTURBE: bandeauEnabled } =
      await this.deps.recupererToutesLesVariablesContenuUseCase.run();
    await mesureSondeRepository.save(mesure);

    return {
      mesure,
      message: statusChangeMessage({
        mesure,
        startedAt: firstAbnormal?.createdAt ?? now,
        bandeauEnabled,
      }),
    };
  }
}
