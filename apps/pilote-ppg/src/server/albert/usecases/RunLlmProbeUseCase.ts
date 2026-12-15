import { $Enums } from "@prisma/client";
import { DEFAULT_MODEL } from "@/server/albert/Albert";
import type { LlmProbe } from "@/server/albert/domain/LlmProbe";
import { nextStatus } from "@/server/albert/domain/probeStatus";
import { statusChangeMessage } from "@/server/albert/domain/statusChangeMessage";
import type { Inject } from "@/server/albert/module";

/**
 * Mesure Albert et en déduit son état (PIL-2122).
 */
export class RunLlmProbeUseCase {
  constructor(
    private readonly deps: Inject<
      "albertProbe" | "llmProbeRepository" | "getProbeReferenceQuery"
    >,
  ) {}

  async execute({ now = new Date() }: { now?: Date } = {}): Promise<{
    probe: LlmProbe;
    /** À envoyer à l'équipe ; null tant que l'état ne change pas. */
    message: string | null;
  }> {
    const { albertProbe, llmProbeRepository, getProbeReferenceQuery } =
      this.deps;

    const measure = await albertProbe.measure();
    const previous = await llmProbeRepository.findLatest();
    const { medianMs: referenceMs } = await getProbeReferenceQuery.run({
      model: DEFAULT_MODEL,
    });
    const probe: LlmProbe = {
      ...measure,
      createdAt: now,
      referenceMs,
      status: nextStatus({ previous, measure, referenceMs, now }),
    };

    const previousStatus = previous?.status ?? $Enums.llm_probe_status.NORMAL;
    if (probe.status === previousStatus) {
      await llmProbeRepository.save(probe);
      return { probe, message: null };
    }

    // Lu avant l'enregistrement : une mesure de retour à la normale prendrait
    // sinon la place de la première mesure anormale.
    const firstAbnormal = await llmProbeRepository.findLatestNormal();
    await llmProbeRepository.save(probe);

    return {
      probe,
      message: statusChangeMessage({
        probe,
        startedAt: firstAbnormal?.createdAt ?? now,
      }),
    };
  }
}
