import { $Enums } from "@prisma/client";
import type {
  MesureBrute,
  MesureSonde,
} from "@/server/albert/domain/MesureSonde";

/** Une mesure est anormale au-delà de deux fois la référence (PIL-2122). */
const LENTEUR_RATIO = 2;

/** Au-delà, une mesure ne dit plus rien de l'état présent d'Albert. */
export const MESURE_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export const isAbnormal = ({
  durationMs,
  failureReason,
  referenceMs,
}: Pick<
  MesureSonde,
  "durationMs" | "failureReason" | "referenceMs"
>): boolean =>
  failureReason !== null ||
  (durationMs !== null &&
    referenceMs !== null &&
    durationMs > LENTEUR_RATIO * referenceMs);

export const isRecent = ({
  createdAt,
  now,
}: {
  createdAt: Date;
  now: Date;
}): boolean => now.getTime() - createdAt.getTime() < MESURE_MAX_AGE_MS;

/**
 * Il faut deux mesures de suite du même côté pour changer d'état : une mesure
 * isolée ne prévient personne. Après un arrêt de la sonde, la mesure précédente
 * est trop ancienne pour compter, mais l'état est conservé.
 */
export const nextStatus = ({
  previous,
  mesureBrute,
  referenceMs,
  now,
}: {
  previous: MesureSonde | null;
  mesureBrute: MesureBrute;
  referenceMs: number | null;
  now: Date;
}): $Enums.sonde_albert_status => {
  if (!previous) return $Enums.sonde_albert_status.NORMAL;

  const abnormal = isAbnormal({ ...mesureBrute, referenceMs });
  const followsSameSide =
    isRecent({ createdAt: previous.createdAt, now }) &&
    isAbnormal(previous) === abnormal;
  if (!followsSameSide) return previous.status;

  return abnormal
    ? $Enums.sonde_albert_status.PERTURBE
    : $Enums.sonde_albert_status.NORMAL;
};
