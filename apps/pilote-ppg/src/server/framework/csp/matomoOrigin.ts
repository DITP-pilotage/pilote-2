const WEB_PROTOCOLS = ["http:", "https:"];

/**
 * Origine de l'URL Matomo configurée, à autoriser dans la CSP. La valeur vient de
 * l'environnement et peut ne pas être une URL (`TBD` dans `.env.example`) : elle est
 * alors ignorée au lieu de faire lever chaque requête.
 */
export const matomoOriginOf = (
  rawUrl: string | undefined,
): string | undefined => {
  if (rawUrl === undefined) return undefined;
  if (!URL.canParse(rawUrl)) return undefined;

  const url = new URL(rawUrl);
  return WEB_PROTOCOLS.includes(url.protocol) ? url.origin : undefined;
};
