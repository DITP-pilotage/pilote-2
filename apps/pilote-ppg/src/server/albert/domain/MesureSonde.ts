import type { $Enums } from "@prisma/client";

/** Au-delà, une mesure de la sonde compte comme une panne (PIL-2122). */
export const SONDE_TIMEOUT_MS = 25_000;

/** Ce que la sonde a mesuré sur une question fixe posée à l'API Albert. */
export type MesureBrute = {
  model: string;
  /** Durée totale de la réponse, la valeur comparée ; null en cas d'échec. */
  durationMs: number | null;
  timeToFirstOutputMs: number | null;
  outputTokens: number | null;
  /** null si la mesure a réussi. */
  failureReason: string | null;
};

/** Une mesure, avec la référence du moment et l'état qui en résulte. */
export type MesureSonde = MesureBrute & {
  createdAt: Date;
  /** null tant que la référence n'existe pas. */
  referenceMs: number | null;
  status: $Enums.sonde_albert_status;
};
