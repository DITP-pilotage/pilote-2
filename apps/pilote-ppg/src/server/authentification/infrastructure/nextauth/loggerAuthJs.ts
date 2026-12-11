import type { NextAuthConfig } from "next-auth";
import { logger } from "@/server/framework/logger";
import type { CategorieLog } from "@/utils/categoriesLog";

const CATEGORIE: CategorieLog = "auth";
const SOURCE = "authjs";

type AuthJsLogContext = Record<string, unknown> & { categorie: CategorieLog };

type HttpResponseContext = { causeStatus: number; causeUrl?: string };

const withoutQueryString = (url: string): string | undefined => {
  if (!URL.canParse(url)) {
    return undefined;
  }
  const { origin, pathname } = new URL(url);
  return `${origin}${pathname}`;
};

/**
 * Quand le fournisseur d'identité répond autre chose que ce qu'attend le
 * protocole, la cause est la réponse HTTP elle-même. Elle est reconnue à sa
 * forme et non par `instanceof` : la classe `Response` peut différer d'un
 * contexte d'exécution à l'autre. Le corps n'est jamais lu, et l'adresse est
 * amputée de ses paramètres, qui peuvent porter un code ou un jeton.
 */
const readHttpResponse = (value: unknown): HttpResponseContext | undefined => {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const { status, url } = value as { status?: unknown; url?: unknown };
  if (typeof status !== "number") {
    return undefined;
  }
  const causeUrl =
    typeof url === "string" ? withoutQueryString(url) : undefined;
  return { causeStatus: status, ...(causeUrl ? { causeUrl } : {}) };
};

/**
 * La cause prend trois formes : l'erreur d'origine elle-même, la réponse HTTP
 * du fournisseur d'identité, ou un objet qui range l'erreur d'origine dans
 * `err` et y ajoute des données libres, qui peuvent contenir le profil OIDC ou
 * des jetons. Ces données ne sont donc pas recopiées : ces logs sont lisibles
 * depuis le panel administrateur, `provider` est la seule dont on ait besoin
 * pour distinguer un échec ProConnect d'un échec Keycloak.
 */
const readCause = (
  cause: unknown,
): {
  originalError?: Error;
  provider?: string;
  httpResponse?: HttpResponseContext;
} => {
  if (cause instanceof Error) {
    return {
      originalError: cause,
      httpResponse: readHttpResponse(cause.cause),
    };
  }
  if (typeof cause !== "object" || cause === null) {
    return {};
  }
  const { err, provider } = cause as { err?: unknown; provider?: unknown };
  const originalError = err instanceof Error ? err : undefined;
  return {
    originalError,
    provider: typeof provider === "string" ? provider : undefined,
    httpResponse:
      readHttpResponse(originalError?.cause) ?? readHttpResponse(cause),
  };
};

export const buildAuthJsErrorEvent = (
  error: Error,
): { message: string; context: AuthJsLogContext } => {
  const type = (error as { type?: unknown }).type;
  const nom = typeof type === "string" ? type : error.name;
  const { originalError, provider, httpResponse } = readCause(error.cause);

  return {
    message: `Échec du flux d'authentification : ${nom}`,
    context: {
      categorie: CATEGORIE,
      source: SOURCE,
      errorType: nom,
      errorMessage: error.message,
      ...(provider ? { provider } : {}),
      ...(originalError ? { causeMessage: originalError.message } : {}),
      ...httpResponse,
      errorStack: originalError?.stack ?? error.stack,
    },
  };
};

/**
 * Sans ceci, tout échec du flux OIDC — userinfo en erreur, `state` ou `nonce`
 * invalide, échange de token refusé — reste dans le logger interne d'Auth.js,
 * c'est-à-dire la sortie standard : l'utilisateur voit un message générique sur
 * /connexion et l'administrateur n'a rien dans le panel Logs.
 */
export const loggerAuthJs: NonNullable<NextAuthConfig["logger"]> = {
  error: (error) => {
    const { message, context } = buildAuthJsErrorEvent(error);
    logger.error(context, message);
  },
  warn: (code) => {
    logger.warn(
      { categorie: CATEGORIE, source: SOURCE, code },
      `Avertissement Auth.js : ${code}`,
    );
  },
  // `debug` est volontairement laissé à Auth.js. Son `setLogger` neutralise le
  // niveau debug quand l'option `debug` est fausse, puis réinstalle sans
  // condition celui qu'on lui fournit : surcharger ce niveau le rendrait actif
  // en production. Il y passe par ailleurs des profils OIDC bruts, qui n'ont
  // rien à faire dans le panel administrateur.
};
