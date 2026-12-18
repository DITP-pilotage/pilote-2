import { $Enums } from "@prisma/client";
import { DateTime } from "luxon";
import { formatSeconds } from "@/components/PagePanelAdministrateur/Albert/turnCostFormat";
import type { SondeStatus } from "@/server/albert/queries/GetSondeStatusQuery";
import { MIN_REFERENCE_DAYS } from "@/shared/albert/referenceSonde";
import { formatSondeMoment, formatSondeStart } from "@/shared/albert/sondeTime";

const describeState = ({
  sondeStatus: { status, perturbationStartedAt, latest },
  now,
}: {
  sondeStatus: SondeStatus;
  now: Date;
}): string => {
  if (latest === null) return "Aucune mesure pour l'instant.";
  if (status === $Enums.sonde_albert_status.NORMAL) return "État : normal.";

  const start =
    perturbationStartedAt === null
      ? ""
      : ` depuis ${formatSondeStart({ date: perturbationStartedAt, now })}`;
  return `Albert est perturbé${start}.`;
};

const describeLatest = ({
  latest,
  now,
}: {
  latest: SondeStatus["latest"];
  now: Date;
}): string | null => {
  if (latest === null) return null;

  const result =
    latest.durationMs === null
      ? "échec"
      : formatSeconds({ ms: latest.durationMs });
  return `Dernière mesure ${formatSondeMoment({ date: latest.createdAt, now })} : ${result}.`;
};

const describeReference = ({
  medianMs,
  days,
  since,
}: SondeStatus["reference"]): string => {
  const measuredDays = `${days} ${days > 1 ? "jours" : "jour"} de mesures`;

  if (medianMs === null || since === null) {
    return `Référence en construction : ${measuredDays} sur ${MIN_REFERENCE_DAYS}. Les lenteurs ne sont pas encore détectées.`;
  }

  const firstDay = DateTime.fromISO(since).setLocale("fr").toFormat("d LLLL");
  return `Référence : ${formatSeconds({ ms: medianMs })}, médiane de ${measuredDays} depuis le ${firstDay}.`;
};

/** Ce que le panel administrateur dit de la sonde (PIL-2122). */
export const sondeStatusText = ({
  sondeStatus,
  now,
}: {
  sondeStatus: SondeStatus;
  now: Date;
}): { state: string; latest: string | null; reference: string } => ({
  state: describeState({ sondeStatus, now }),
  latest: describeLatest({ latest: sondeStatus.latest, now }),
  reference: describeReference(sondeStatus.reference),
});
