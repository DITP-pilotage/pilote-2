/**
 * Au-delà, l'API écrit plus lentement que d'habitude (PIL-2084) : 6 ms par
 * token écrit en régime normal, 22 ms relevés pendant le ralentissement du
 * 5 novembre 2026.
 */
export const SLOW_MS_PER_OUTPUT_TOKEN = 12;

const seconds = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export const formatSeconds = ({ ms }: { ms: number }) =>
  `${seconds.format(ms / 1000)} s`;

export const formatCount = ({ value }: { value: number }) =>
  integer.format(value);

export const formatMsPerToken = ({ value }: { value: number }) =>
  `${decimal.format(value)} ms`;

/** La vitesse de l'API sur un tour : temps d'attente du modèle par token écrit. */
export const msPerOutputToken = ({
  modelResponseMs,
  totalOutputTokens,
}: {
  modelResponseMs: number | null;
  totalOutputTokens: number | null;
}) =>
  modelResponseMs === null || !totalOutputTokens
    ? null
    : modelResponseMs / totalOutputTokens;

export const isSlow = ({ value }: { value: number | null }) =>
  value !== null && value > SLOW_MS_PER_OUTPUT_TOKEN;
