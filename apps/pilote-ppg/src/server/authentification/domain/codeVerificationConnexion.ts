import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

/**
 * Code à usage unique envoyé par e-mail à chaque nouvelle session ouverte via
 * Keycloak (PIL-2017). Il prouve que la personne qui vient de saisir le mot de
 * passe a aussi accès à la boîte du compte.
 *
 * Le code est rattaché à la session PILOTE (`sessionId`, tiré au moment de la
 * connexion) : il ne vaut que pour elle, et une nouvelle session en exige un
 * nouveau.
 */
export const DUREE_VALIDITE_CODE_EN_MINUTES = 10;
export const NOMBRE_MAX_TENTATIVES_PAR_CODE = 5;
export const DELAI_MIN_ENTRE_DEUX_ENVOIS_EN_SECONDES = 60;
export const NOMBRE_MAX_ENVOIS_PAR_SESSION = 5;

/**
 * Porté par le JWT de session. Absent quand aucun code n'est exigé (ProConnect,
 * flip coupé à la connexion) : la session est alors pleinement ouverte.
 */
export type StatutVerificationEmail = "en_attente" | "validee";

export type CodeVerificationConnexion = {
  id: string;
  empreinte: string;
  dateEnvoi: Date;
  dateExpiration: Date;
  nombreTentatives: number;
  dateValidation: Date | null;
};

export type ResultatVerificationCode =
  | { statut: "valide" }
  | { statut: "incorrect"; tentativesRestantes: number }
  | { statut: "expire" }
  | { statut: "tentatives_epuisees" }
  | { statut: "aucun_code" };

export type DecisionEnvoi = "autorise" | "trop_tot" | "plafond_atteint";

export const genererCode = (): string =>
  randomInt(0, 1_000_000).toString().padStart(6, "0");

/**
 * Seule l'empreinte est stockée. La clé secrète empêche de retrouver un code à
 * partir d'une copie de la base, et le `sessionId` empêche qu'une empreinte
 * vaille pour une autre session.
 */
export const empreinteDuCode = ({
  code,
  sessionId,
  secret,
}: {
  code: string;
  sessionId: string;
  secret: string;
}): string =>
  createHmac("sha256", secret).update(`${sessionId}:${code}`).digest("hex");

const empreintesIdentiques = (
  empreinteAttendue: string,
  empreinteSaisie: string,
): boolean => {
  const attendue = Buffer.from(empreinteAttendue, "hex");
  const saisie = Buffer.from(empreinteSaisie, "hex");
  return attendue.length === saisie.length && timingSafeEqual(attendue, saisie);
};

/**
 * `code` est le dernier code envoyé pour la session : un renvoi rend les codes
 * précédents caducs.
 */
export const verifierCode = ({
  code,
  empreinteSaisie,
  maintenant,
}: {
  code: CodeVerificationConnexion | null;
  empreinteSaisie: string;
  maintenant: Date;
}): ResultatVerificationCode => {
  if (!code || code.dateValidation) {
    return { statut: "aucun_code" };
  }
  if (code.nombreTentatives >= NOMBRE_MAX_TENTATIVES_PAR_CODE) {
    return { statut: "tentatives_epuisees" };
  }
  if (maintenant >= code.dateExpiration) {
    return { statut: "expire" };
  }
  if (empreintesIdentiques(code.empreinte, empreinteSaisie)) {
    return { statut: "valide" };
  }
  return {
    statut: "incorrect",
    tentativesRestantes:
      NOMBRE_MAX_TENTATIVES_PAR_CODE - (code.nombreTentatives + 1),
  };
};

export const deciderEnvoi = ({
  nombreEnvois,
  dateDernierEnvoi,
  maintenant,
}: {
  nombreEnvois: number;
  dateDernierEnvoi: Date | null;
  maintenant: Date;
}): DecisionEnvoi => {
  if (nombreEnvois >= NOMBRE_MAX_ENVOIS_PAR_SESSION) {
    return "plafond_atteint";
  }
  if (
    dateDernierEnvoi &&
    maintenant.getTime() - dateDernierEnvoi.getTime() <
      DELAI_MIN_ENTRE_DEUX_ENVOIS_EN_SECONDES * 1000
  ) {
    return "trop_tot";
  }
  return "autorise";
};

export const dateExpirationDuCode = ({
  dateEnvoi,
}: {
  dateEnvoi: Date;
}): Date =>
  new Date(dateEnvoi.getTime() + DUREE_VALIDITE_CODE_EN_MINUTES * 60 * 1000);

/**
 * « tristan.conti@exemple.gouv.fr » devient « t•••@exemple.gouv.fr » : assez
 * pour reconnaître sa boîte, sans afficher l'adresse en entier.
 */
export const masquerAdresseElectronique = (adresse: string): string => {
  const [identifiant, domaine] = adresse.split("@");
  if (!identifiant || !domaine) {
    return "•••";
  }
  return `${identifiant[0]}•••@${domaine}`;
};
