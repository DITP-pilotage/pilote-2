import { $Enums } from "@prisma/client";
import { DEFAULT_MODEL } from "@/server/albert/Albert";
import type { LlmProbe } from "@/server/albert/domain/LlmProbe";
import { nextStatus } from "@/server/albert/domain/probeStatus";
import { statusChangeMessage } from "@/server/albert/domain/statusChangeMessage";
import type { Inject } from "@/server/albert/module";

/**
 * Mesure Albert, en déduit son état et prévient l'équipe s'il change
 * (PIL-2122).
 */
export class RunLlmProbeUseCase {
  constructor(
    private readonly deps: Inject<
      | "albertProbe"
      | "llmProbeRepository"
      | "getProbeReferenceQuery"
      | "teamNotifier"
    >,
  ) {}

  async execute({ now = new Date() }: { now?: Date } = {}): Promise<LlmProbe> {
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
      return probe;
    }

    // Lu avant l'enregistrement : une mesure de retour à la normale prendrait
    // sinon la place de la première mesure anormale.
    const firstAbnormal = await llmProbeRepository.findLatestNormal();
    await llmProbeRepository.save(probe);
    this.deps.teamNotifier.notify({
      message: statusChangeMessage({
        probe,
        startedAt: firstAbnormal?.createdAt ?? now,
      }),
    });

    return probe;
  }
}
