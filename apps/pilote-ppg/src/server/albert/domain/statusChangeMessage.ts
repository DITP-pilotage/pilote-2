import { $Enums } from "@prisma/client";
import { Duration } from "luxon";
import { formatSeconds } from "@/components/PagePanelAdministrateur/Albert/turnCostFormat";
import {
  type MesureSonde,
  SONDE_TIMEOUT_MS,
} from "@/server/albert/domain/MesureSonde";
import { formatSondeTime } from "@/shared/albert/sondeTime";

const ratio = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const BANDEAU_DISABLED = "Le bandeau est désactivé.";

const HTTP_REASON = /^HTTP_(\d+)$/;

const describeFailure = (failureReason: string): string => {
  const statusCode = HTTP_REASON.exec(failureReason)?.[1];
  if (statusCode) return `Panne : erreur ${statusCode} de l'API`;

  switch (failureReason) {
    case "TIMEOUT":
      return `Panne : aucune réponse en ${SONDE_TIMEOUT_MS / 1000} secondes`;
    case "UNEXPECTED_OUTPUT":
      return "Panne : réponse inattendue";
    default:
      return "Panne : erreur inconnue";
  }
};

const describeCause = ({
  durationMs,
  referenceMs,
  failureReason,
}: MesureSonde): string => {
  if (failureReason !== null) return describeFailure(failureReason);
  if (durationMs === null || referenceMs === null) {
    throw new Error("Une lenteur se juge avec une durée et une référence");
  }
  return `Lenteur : ${formatSeconds({ ms: durationMs })} en réponse à la sonde, contre ${formatSeconds({ ms: referenceMs })} d'habitude (× ${ratio.format(durationMs / referenceMs)})`;
};

const describeRecovery = ({
  mesure,
  startedAt,
  bandeauEnabled,
}: {
  mesure: MesureSonde;
  startedAt: Date;
  bandeauEnabled: boolean;
}): string[] => {
  const time = formatSondeTime({ date: mesure.createdAt });

  // Sans référence, une lenteur ne se voit pas : on ne sait pas si Albert a
  // retrouvé sa vitesse.
  if (mesure.referenceMs === null) {
    return [
      `✅ Albert n'est plus signalé comme perturbé depuis ${time}`,
      "Référence en construction : seules les pannes sont détectées pour l'instant.",
    ];
  }

  const length = Duration.fromMillis(
    mesure.createdAt.getTime() - startedAt.getTime(),
  ).toFormat("h 'h' mm");
  return [
    `✅ Albert est revenu à la normale à ${time}`,
    `Perturbation de ${length}. ${bandeauEnabled ? "Le bandeau est retiré." : BANDEAU_DISABLED}`,
  ];
};

/**
 * Le message à l'équipe quand l'état d'Albert change. Une ligne vide sépare les
 * phrases : Tchap reçoit du Markdown, qui colle deux lignes simples.
 */
export const statusChangeMessage = ({
  mesure,
  startedAt,
  bandeauEnabled,
}: {
  mesure: MesureSonde;
  /** La première mesure anormale de la perturbation. */
  startedAt: Date;
  bandeauEnabled: boolean;
}): string => {
  const sentences =
    mesure.status === $Enums.sonde_albert_status.PERTURBE
      ? [
          `⚠️ Albert est perturbé depuis ${formatSondeTime({ date: startedAt })}`,
          describeCause(mesure),
          bandeauEnabled
            ? "Le bandeau est affiché aux utilisateurs."
            : BANDEAU_DISABLED,
        ]
      : describeRecovery({ mesure, startedAt, bandeauEnabled });

  return sentences.join("\n\n");
};
