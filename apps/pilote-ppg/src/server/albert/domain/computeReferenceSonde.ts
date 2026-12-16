import { DateTime } from "luxon";
import { calculerMediane } from "@/client/utils/statistiques/statistiques";
import type { MesureSonde } from "@/server/albert/domain/MesureSonde";
import { isAbnormal } from "@/server/albert/domain/sondeStatus";
import {
  MIN_REFERENCE_DAYS,
  REFERENCE_DAYS,
} from "@/shared/albert/referenceSonde";

/** La durée habituelle de la réponse à la sonde. */
export type ReferenceSonde = {
  /** Arrondie à la milliseconde ; null sous MIN_REFERENCE_DAYS. */
  medianMs: number | null;
  days: number;
  /** Premier jour compté, AAAA-MM-JJ, heure de Paris. */
  since: string | null;
};

export type MesureForReference = Pick<
  MesureSonde,
  "createdAt" | "durationMs" | "failureReason" | "referenceMs"
>;

/** En semaine, de 8 h à 19 h : l'API est plus rapide la nuit. */
const isWorkingTime = ({ weekday, hour }: DateTime): boolean =>
  weekday <= 5 && hour >= 8 && hour < 19;

/**
 * La médiane des mesures normales prises aux heures de bureau. Elle porte sur
 * les derniers jours *mesurés*, pas sur des jours calendaires : une longue
 * perturbation n'entre pas dans la référence et ne la fait pas disparaître non
 * plus.
 */
export const computeReferenceSonde = ({
  mesures,
}: {
  mesures: MesureForReference[];
}): ReferenceSonde => {
  const keptMesures = mesures
    .filter((mesure) => !isAbnormal(mesure))
    .map(({ createdAt, durationMs }) => ({
      durationMs,
      parisTime: DateTime.fromJSDate(createdAt, { zone: "Europe/Paris" }),
    }))
    .filter(({ parisTime }) => isWorkingTime(parisTime))
    .map(({ durationMs, parisTime }) => ({
      durationMs,
      day: parisTime.toFormat("yyyy-MM-dd"),
    }));

  const days = [...new Set(keptMesures.map(({ day }) => day))]
    .sort()
    .slice(-REFERENCE_DAYS);
  const median = calculerMediane(
    keptMesures
      .filter(({ day }) => days.includes(day))
      .map(({ durationMs }) => durationMs),
  );

  return {
    medianMs:
      median !== null && days.length >= MIN_REFERENCE_DAYS
        ? Math.round(median)
        : null,
    days: days.length,
    since: days.at(0) ?? null,
  };
};
