import { $Enums } from "@prisma/client";
import type { LlmProbe, ProbeMeasure } from "@/server/albert/domain/LlmProbe";

/** Une mesure est anormale au-delà de deux fois la référence (PIL-2122). */
export const SLOWNESS_RATIO = 2;

/** Au-delà, une mesure ne dit plus rien de l'état présent d'Albert. */
export const PROBE_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export const isAbnormal = ({
  durationMs,
  failureReason,
  referenceMs,
}: Pick<LlmProbe, "durationMs" | "failureReason" | "referenceMs">): boolean =>
  failureReason !== null ||
  (durationMs !== null &&
    referenceMs !== null &&
    durationMs > SLOWNESS_RATIO * referenceMs);

export const isRecent = ({
  createdAt,
  now,
}: {
  createdAt: Date;
  now: Date;
}): boolean => now.getTime() - createdAt.getTime() < PROBE_MAX_AGE_MS;

/**
 * Il faut deux mesures de suite du même côté pour changer d'état : une mesure
 * isolée ne prévient personne. Après un arrêt de la sonde, la mesure précédente
 * est trop ancienne pour compter, mais l'état est conservé.
 */
export const nextStatus = ({
  previous,
  measure,
  referenceMs,
  now,
}: {
  previous: LlmProbe | null;
  measure: ProbeMeasure;
  referenceMs: number | null;
  now: Date;
}): $Enums.llm_probe_status => {
  if (!previous) return $Enums.llm_probe_status.NORMAL;

  const abnormal = isAbnormal({ ...measure, referenceMs });
  const followsSameSide =
    isRecent({ createdAt: previous.createdAt, now }) &&
    isAbnormal(previous) === abnormal;
  if (!followsSameSide) return previous.status;

  return abnormal
    ? $Enums.llm_probe_status.DEGRADED
    : $Enums.llm_probe_status.NORMAL;
};
