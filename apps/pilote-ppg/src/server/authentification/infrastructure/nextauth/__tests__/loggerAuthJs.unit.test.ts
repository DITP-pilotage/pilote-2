import { buildAuthJsErrorEvent } from "@/server/authentification/infrastructure/nextauth/loggerAuthJs";

class ErreurAuthJs extends Error {
  readonly type: string;

  constructor({
    type,
    message,
    cause,
  }: {
    type: string;
    message: string;
    cause?: unknown;
  }) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "OAuthCallbackError";
    this.type = type;
  }
}

const reponseHttp = ({
  status,
  url,
}: {
  status: number;
  url: string;
}): Response => {
  const reponse = new Response(null, { status });
  Object.defineProperty(reponse, "url", { value: url });
  return reponse;
};

describe("buildAuthJsErrorEvent", () => {
  it("prend le type Auth.js comme message, plus lisible que le nom de classe", () => {
    const erreur = new ErreurAuthJs({
      type: "OAuthCallbackError",
      message: "Echec du callback",
    });

    expect(buildAuthJsErrorEvent(erreur)).toMatchObject({
      message: "Échec du flux d'authentification : OAuthCallbackError",
      context: { errorMessage: "Echec du callback" },
    });
  });

  it("retombe sur le nom de l'erreur quand ce n'est pas une erreur Auth.js typée", () => {
    const erreur = new TypeError("fetch failed");

    expect(buildAuthJsErrorEvent(erreur)).toMatchObject({
      message: "Échec du flux d'authentification : TypeError",
    });
  });

  it("remonte l'erreur d'origine portée par la cause", () => {
    const origine = new Error("Appel userinfo ProConnect en échec (502)");
    const erreur = new ErreurAuthJs({
      type: "OAuthProfileParseError",
      message: "Profil illisible",
      cause: { err: origine, provider: "proconnect" },
    });

    expect(buildAuthJsErrorEvent(erreur).context).toMatchObject({
      provider: "proconnect",
      causeMessage: "Appel userinfo ProConnect en échec (502)",
    });
  });

  it("remonte l'erreur d'origine quand elle est elle-même la cause", () => {
    const erreur = new ErreurAuthJs({
      type: "InvalidCheck",
      message: "pkceCodeVerifier value could not be parsed",
      cause: new Error("pkceCodeVerifier cookie was missing"),
    });

    expect(buildAuthJsErrorEvent(erreur).context).toMatchObject({
      causeMessage: "pkceCodeVerifier cookie was missing",
    });
  });

  it("remonte le code HTTP et l'adresse appelée quand la cause est une réponse du fournisseur d'identité", () => {
    const erreur = new Error("Réponse de découverte non conforme", {
      cause: reponseHttp({
        status: 503,
        url: "https://idp.exemple.gouv.fr/api/v2/.well-known/openid-configuration",
      }),
    });

    expect(buildAuthJsErrorEvent(erreur).context).toMatchObject({
      causeStatus: 503,
      causeUrl:
        "https://idp.exemple.gouv.fr/api/v2/.well-known/openid-configuration",
    });
  });

  it("remonte le code HTTP quand la réponse est portée par l'erreur d'origine", () => {
    const origine = new Error("Réponse de découverte non conforme", {
      cause: reponseHttp({
        status: 503,
        url: "https://idp.exemple.gouv.fr/api/v2/.well-known/openid-configuration",
      }),
    });
    const erreur = new ErreurAuthJs({
      type: "CallbackRouteError",
      message: "Echec du callback",
      cause: { err: origine, provider: "proconnect" },
    });

    expect(buildAuthJsErrorEvent(erreur).context).toMatchObject({
      provider: "proconnect",
      causeStatus: 503,
    });
  });

  it("ne journalise pas les paramètres de l'adresse appelée, qui peuvent porter un code ou un jeton", () => {
    const erreur = new Error("Réponse non conforme", {
      cause: reponseHttp({
        status: 400,
        url: "https://idp.exemple.gouv.fr/api/v2/token?code=code-secret",
      }),
    });

    const context = buildAuthJsErrorEvent(erreur).context;

    expect(context).toMatchObject({
      causeUrl: "https://idp.exemple.gouv.fr/api/v2/token",
    });
    expect(JSON.stringify(context)).not.toContain("code-secret");
  });

  it("expose la pile de la cause comme trace persistée", () => {
    const origine = new Error("boum");
    const erreur = new ErreurAuthJs({
      type: "OAuthCallbackError",
      message: "Echec du callback",
      cause: { err: origine },
    });

    expect(buildAuthJsErrorEvent(erreur).context.errorStack).toBe(
      origine.stack,
    );
  });

  it("ne recopie pas les données arbitraires de la cause, qui peuvent porter une identité ou un jeton", () => {
    const erreur = new ErreurAuthJs({
      type: "OAuthCallbackError",
      message: "Echec du callback",
      cause: {
        err: new Error("boum"),
        provider: "proconnect",
        profile: { email: "agent@exemple.gouv.fr" },
        access_token: "jeton-secret",
      },
    });

    const context = buildAuthJsErrorEvent(erreur).context;

    expect(context).not.toHaveProperty("profile");
    expect(context).not.toHaveProperty("access_token");
    expect(JSON.stringify(context)).not.toContain("agent@exemple.gouv.fr");
    expect(JSON.stringify(context)).not.toContain("jeton-secret");
  });

  it("journalise en catégorie auth, dans la source authjs", () => {
    const erreur = new ErreurAuthJs({
      type: "Configuration",
      message: "Provider mal configuré",
    });

    expect(buildAuthJsErrorEvent(erreur).context).toMatchObject({
      categorie: "auth",
      source: "authjs",
    });
  });

  it("supporte une cause qui n'est pas de la forme attendue par Auth.js", () => {
    const erreur = new ErreurAuthJs({
      type: "OAuthCallbackError",
      message: "Echec du callback",
      cause: "une chaîne",
    });

    expect(() => buildAuthJsErrorEvent(erreur)).not.toThrow();
    expect(buildAuthJsErrorEvent(erreur).context).not.toHaveProperty(
      "causeMessage",
    );
  });
});
