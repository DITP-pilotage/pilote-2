import { $Enums } from "@prisma/client";
import { Duration } from "luxon";
import { formatSeconds } from "@/components/PagePanelAdministrateur/Albert/turnCostFormat";
import {
  type LlmProbe,
  PROBE_TIMEOUT_MS,
} from "@/server/albert/domain/LlmProbe";
import { formatProbeTime } from "@/shared/albert/probeTime";

const ratio = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const HTTP_REASON = /^HTTP_(\d+)$/;

const describeFailure = (failureReason: string): string => {
  const statusCode = HTTP_REASON.exec(failureReason)?.[1];
  if (statusCode) return `Panne : erreur ${statusCode} de l'API`;

  switch (failureReason) {
    case "TIMEOUT":
      return `Panne : aucune réponse en ${PROBE_TIMEOUT_MS / 1000} secondes`;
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
}: LlmProbe): string => {
  if (failureReason !== null) return describeFailure(failureReason);
  if (durationMs === null || referenceMs === null) {
    throw new Error("Une lenteur se juge avec une durée et une référence");
  }
  return `Lenteur : ${formatSeconds({ ms: durationMs })} en réponse à la sonde, contre ${formatSeconds({ ms: referenceMs })} d'habitude (× ${ratio.format(durationMs / referenceMs)})`;
};

const describeRecovery = ({
  probe,
  startedAt,
}: {
  probe: LlmProbe;
  startedAt: Date;
}): string[] => {
  const time = formatProbeTime({ date: probe.createdAt });

  // Sans référence, une lenteur ne se voit pas : on ne sait pas si Albert a
  // retrouvé sa vitesse.
  if (probe.referenceMs === null) {
    return [
      `✅ Albert n'est plus signalé comme perturbé depuis ${time}`,
      "Référence en construction : seules les pannes sont détectées pour l'instant.",
    ];
  }

  const length = Duration.fromMillis(
    probe.createdAt.getTime() - startedAt.getTime(),
  ).toFormat("h 'h' mm");
  return [
    `✅ Albert est revenu à la normale à ${time}`,
    `Perturbation de ${length}.`,
  ];
};

/**
 * Le message à l'équipe quand l'état d'Albert change. Une ligne vide sépare les
 * phrases : Tchap reçoit du Markdown, qui colle deux lignes simples.
 */
export const statusChangeMessage = ({
  probe,
  startedAt,
}: {
  probe: LlmProbe;
  /** La première mesure anormale de la perturbation. */
  startedAt: Date;
}): string => {
  const sentences =
    probe.status === $Enums.llm_probe_status.DEGRADED
      ? [
          `⚠️ Albert est perturbé depuis ${formatProbeTime({ date: startedAt })}`,
          describeCause(probe),
        ]
      : describeRecovery({ probe, startedAt });

  return sentences.join("\n\n");
};
