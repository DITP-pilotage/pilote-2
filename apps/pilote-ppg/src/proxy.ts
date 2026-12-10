import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { cheminDeRetourSur } from "@/server/authentification/domain/cheminDeRetour";
import {
  CHEMIN_CONNEXION,
  CHEMIN_VERIFICATION_EMAIL,
  PREFIXE_API_VERIFICATION_EMAIL,
} from "@/server/authentification/domain/cheminsAuthentification";
import { getContainer } from "@/server/dependances";
import { isCrossOriginUnsafeRequest } from "@/server/framework/guards/crossOriginRequest";
import { logger } from "./server/framework/logger";

/**
 * Le contenu du JWT vient du réseau : on le valide au lieu de l'affirmer par
 * un cast. Un token sans email exploitable n'ouvre aucun accès, il retombe sur
 * le statut `inconnu`.
 */
const utilisateurDuTokenSchema = z.object({ email: z.string().min(1) });

function generateNonce(): string {
  // Utiliser crypto.getRandomValues de manière compatible avec tous les environnements
  let nonce = "";
  const possible =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

  // Créer un tableau d'octets aléatoires compatible avec tous les environnements
  const array = new Uint8Array(16);

  if (typeof crypto !== "undefined") {
    // Environnement de navigateur ou Node.js récent
    crypto.getRandomValues(array);
  } else {
    // Fallback pour les environnements sans crypto.getRandomValues
    for (let i = 0; i < array.length; i++) {
      array[i] = Math.floor(Math.random() * 256);
    }
  }

  // Convertir les bytes en chaîne base64
  for (const byte of array) {
    nonce += possible.charAt(byte % possible.length);
  }

  return nonce;
}

const urlAvecRetour = (destination: string, request: NextRequest): URL => {
  const url = new URL(destination, request.url);
  const chemin = cheminDeRetourSur({
    chemin: `${request.nextUrl.pathname}${request.nextUrl.search}`,
  });
  if (chemin && chemin !== "/") {
    url.searchParams.set("callbackUrl", chemin);
  }
  return url;
};

const urlDeConnexion = (request: NextRequest): URL =>
  urlAvecRetour(CHEMIN_CONNEXION, request);

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const estAcmeChallenge = pathname.startsWith("/.well-known/acme-challenge/");

  if (
    request.headers.get("x-forwarded-proto") === "http" &&
    !estAcmeChallenge
  ) {
    const httpsUrl = new URL(request.nextUrl.toString());
    httpsUrl.protocol = "https:";
    return NextResponse.redirect(httpsUrl, { status: 308 });
  }

  const nonce = generateNonce();

  const response = NextResponse.next();

  const isDev = process.env.NODE_ENV === "development";

  response.headers.set("x-nonce", nonce);

  // Ajout du CSP pour empecher les attaques XSS côté serveur
  if (isDev) {
    response.headers.set(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://fichiers.numerique.gouv.fr/; font-src 'self'; connect-src https://stats.beta.gouv.fr/ 'self' ws: wss:; frame-src 'self' https://video.finances.gouv.fr/ http://sh1.sendinblue.com https://sh1.sendinblue.com; object-src 'none'; base-uri 'self'; form-action 'self'; media-src 'self' https://video.finances.gouv.fr/ https://fichiers.numerique.gouv.fr/",
    );
  } else {
    response.headers.set(
      "Content-Security-Policy",
      `default-src 'self';
       script-src 'self' 'nonce-${nonce}' https://plausible.4p-analyse.fr https://app.livestorm.co/;
       style-src 'self' 'unsafe-inline';
       img-src 'self' data: blob: https://fichiers.numerique.gouv.fr/;
       font-src 'self' data:;
       connect-src https://stats.beta.gouv.fr/ 'self';
       frame-src 'self' https://video.finances.gouv.fr/ http://sh1.sendinblue.com https://sh1.sendinblue.com;
       object-src 'none';
       base-uri 'self';
       media-src 'self' https://video.finances.gouv.fr/ https://fichiers.numerique.gouv.fr/;
       form-action 'self'`.replace(/\n\s+/g, " "),
    );
  }

  const routesTrpcPubliques = [
    "/api/trpc/gestionContenu.recupererMessageInformation",
    "/api/trpc/gestionContenu.recupererToutesLesVariablesContenu",
  ];

  const estRoutePublique =
    pathname.startsWith("/api/open-api") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith(CHEMIN_CONNEXION) ||
    pathname.startsWith("/api/test") ||
    pathname.startsWith("/api/admin/cron") ||
    pathname.startsWith("/api/admin/unitaire") ||
    pathname.startsWith("/api/admin/acme-challenge") ||
    estAcmeChallenge ||
    // Égalité stricte : un préfixe laisserait passer un batch commençant par cette lecture.
    pathname === "/api/trpc/analytics.dimensionSlots" ||
    routesTrpcPubliques.some((route) => pathname.startsWith(route));

  if (!estRoutePublique) {
    if (isCrossOriginUnsafeRequest(request)) {
      logger.warn(
        {
          categorie: "auth",
          source: "proxy",
          chemin: pathname,
          secFetchSite: request.headers.get("sec-fetch-site"),
          origine: request.headers.get("origin"),
        },
        "Requête inter-origine refusée",
      );
      return NextResponse.json(
        { message: "Requête inter-origine refusée" },
        { status: 403 },
      );
    }

    const useSecureCookies =
      process.env.NEXTAUTH_URL?.startsWith("https://") ?? false;

    const token = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
      secureCookie: useSecureCookies,
    });

    if (!token) {
      return NextResponse.redirect(urlDeConnexion(request), { status: 303 });
    }

    if (!process.env.DEV_PASSWORD) {
      const utilisateurDuToken = utilisateurDuTokenSchema.safeParse(token.user);
      const email = utilisateurDuToken.success
        ? utilisateurDuToken.data.email
        : undefined;
      const statutCompteQuery =
        getContainer("gestionUtilisateur").cradle.statutCompteQuery;
      const statut = email
        ? await statutCompteQuery.recuperer({ email })
        : "inconnu";

      if (statut !== "actif") {
        logger.info(
          { categorie: "auth", source: "proxy", statut },
          "Session invalidée : compte non actif",
        );

        const redirectResponse = NextResponse.redirect(
          urlDeConnexion(request),
          { status: 303 },
        );

        const authCookiePrefixes = [
          "next-auth.session-token",
          "__Secure-next-auth.session-token",
          "authjs.session-token",
          "__Secure-authjs.session-token",
          "authjs.callback-url",
          "authjs.csrf-token",
          "next-auth.callback-url",
          "next-auth.csrf-token",
        ];

        for (const { name } of request.cookies.getAll()) {
          if (authCookiePrefixes.some((prefix) => name.startsWith(prefix))) {
            redirectResponse.cookies.set(name, "", {
              expires: new Date(0),
              path: "/",
              httpOnly: true,
              // Doit matcher les attributs de la pose : un cookie `__Secure-`
              // n'est ni posé ni effacé sans l'attribut Secure, et NextAuth le
              // nomme ainsi dès que NEXTAUTH_URL est en https. Sans ça le
              // navigateur ignore le clear et on part en boucle de
              // redirections. Ce chemin est emprunté à chaque désactivation de
              // compte, donc bien plus souvent qu'avec l'introspection.
              secure: useSecureCookies,
              sameSite: "lax",
            });
          }
        }

        return redirectResponse;
      }
    }

    // Session Keycloak ouverte mais code e-mail pas encore saisi : seules les
    // routes de vérification restent accessibles (PIL-2017). L'écran de saisie
    // est sous CHEMIN_CONNEXION, donc déjà public.
    if (
      token.verificationEmail === "en_attente" &&
      !pathname.startsWith(PREFIXE_API_VERIFICATION_EMAIL)
    ) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { message: "Vérification de l'adresse électronique requise" },
          { status: 401 },
        );
      }
      return NextResponse.redirect(
        urlAvecRetour(CHEMIN_VERIFICATION_EMAIL, request),
        { status: 303 },
      );
    }
  }

  return response;
}

export const config = {
  // s'applique à toutes les urls sauf / - ^/js/ - ^/fonts/ - ^/dsfr/ - _next/static - _next/image - favicon.ico
  matcher: [
    "/((?!js/|fonts/|dsfr/|_next/static|_next/image|favicon.ico|favicon/).+)",
  ],
};
