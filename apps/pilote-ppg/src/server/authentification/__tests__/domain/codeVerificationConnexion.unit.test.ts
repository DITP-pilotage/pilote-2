import {
  CodeVerificationConnexion,
  deciderEnvoi,
  empreinteDuCode,
  masquerAdresseElectronique,
  verifierCode,
} from "@/server/authentification/domain/codeVerificationConnexion";

const SECRET = "secret-de-test";
const SESSION_ID = "0b7a3c9e-6a59-4c7e-9b1f-2a8d3e4f5a6b";
const AUTRE_SESSION_ID = "5f1e2d3c-4b5a-4968-8776-655443322110";
const ENVOI = new Date("2026-12-10T09:00:00.000Z");

const empreinte = (code: string, sessionId = SESSION_ID) =>
  empreinteDuCode({ code, sessionId, secret: SECRET });

const codeEnvoye = (
  surcharge: Partial<CodeVerificationConnexion> = {},
): CodeVerificationConnexion => ({
  id: "code-1",
  empreinte: empreinte("123456"),
  dateEnvoi: ENVOI,
  dateExpiration: new Date("2026-12-10T09:10:00.000Z"),
  nombreTentatives: 0,
  dateValidation: null,
  ...surcharge,
});

describe("verifierCode", () => {
  const avantExpiration = new Date("2026-12-10T09:05:00.000Z");

  it("valide le bon code avant son expiration", () => {
    const resultat = verifierCode({
      code: codeEnvoye(),
      empreinteSaisie: empreinte("123456"),
      maintenant: avantExpiration,
    });

    expect(resultat).toEqual({ statut: "valide" });
  });

  it("refuse un code erroné et indique les essais restants", () => {
    const resultat = verifierCode({
      code: codeEnvoye({ nombreTentatives: 1 }),
      empreinteSaisie: empreinte("654321"),
      maintenant: avantExpiration,
    });

    expect(resultat).toEqual({ statut: "incorrect", tentativesRestantes: 3 });
  });

  it("refuse le code d'une autre session, même juste", () => {
    const resultat = verifierCode({
      code: codeEnvoye(),
      empreinteSaisie: empreinte("123456", AUTRE_SESSION_ID),
      maintenant: avantExpiration,
    });

    expect(resultat).toEqual({ statut: "incorrect", tentativesRestantes: 4 });
  });

  it("refuse le bon code une fois expiré", () => {
    const resultat = verifierCode({
      code: codeEnvoye(),
      empreinteSaisie: empreinte("123456"),
      maintenant: new Date("2026-12-10T09:10:00.000Z"),
    });

    expect(resultat).toEqual({ statut: "expire" });
  });

  it("refuse le bon code après cinq essais erronés", () => {
    const resultat = verifierCode({
      code: codeEnvoye({ nombreTentatives: 5 }),
      empreinteSaisie: empreinte("123456"),
      maintenant: avantExpiration,
    });

    expect(resultat).toEqual({ statut: "tentatives_epuisees" });
  });

  it("refuse un code déjà utilisé", () => {
    const resultat = verifierCode({
      code: codeEnvoye({ dateValidation: avantExpiration }),
      empreinteSaisie: empreinte("123456"),
      maintenant: avantExpiration,
    });

    expect(resultat).toEqual({ statut: "aucun_code" });
  });

  it("refuse toute saisie quand aucun code n'a été envoyé", () => {
    const resultat = verifierCode({
      code: null,
      empreinteSaisie: empreinte("123456"),
      maintenant: avantExpiration,
    });

    expect(resultat).toEqual({ statut: "aucun_code" });
  });
});

describe("deciderEnvoi", () => {
  it("autorise le premier envoi", () => {
    expect(
      deciderEnvoi({
        nombreEnvois: 0,
        dateDernierEnvoi: null,
        maintenant: ENVOI,
      }),
    ).toBe("autorise");
  });

  it("refuse un renvoi moins d'une minute après le précédent", () => {
    expect(
      deciderEnvoi({
        nombreEnvois: 1,
        dateDernierEnvoi: ENVOI,
        maintenant: new Date("2026-12-10T09:00:59.000Z"),
      }),
    ).toBe("trop_tot");
  });

  it("autorise un renvoi une minute après le précédent", () => {
    expect(
      deciderEnvoi({
        nombreEnvois: 1,
        dateDernierEnvoi: ENVOI,
        maintenant: new Date("2026-12-10T09:01:00.000Z"),
      }),
    ).toBe("autorise");
  });

  it("refuse un sixième envoi pour la même session", () => {
    expect(
      deciderEnvoi({
        nombreEnvois: 5,
        dateDernierEnvoi: ENVOI,
        maintenant: new Date("2026-12-10T10:00:00.000Z"),
      }),
    ).toBe("plafond_atteint");
  });
});

describe("masquerAdresseElectronique", () => {
  it("ne garde que la première lettre de l'identifiant et le domaine", () => {
    expect(masquerAdresseElectronique("tristan.conti@exemple.gouv.fr")).toBe(
      "t•••@exemple.gouv.fr",
    );
  });
});
