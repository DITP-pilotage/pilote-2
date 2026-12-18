import { z } from "zod";
import type { typeAlerte } from "@/components/_commons/Alerte/Alerte.interface";

export const resultatVerificationSchema = z.discriminatedUnion("statut", [
  z.object({ statut: z.literal("valide") }),
  z.object({
    statut: z.literal("incorrect"),
    tentativesRestantes: z.number(),
  }),
  z.object({ statut: z.literal("expire") }),
  z.object({ statut: z.literal("tentatives_epuisees") }),
  z.object({ statut: z.literal("aucun_code") }),
]);

export const resultatRenvoiSchema = z.object({
  statut: z.enum([
    "envoye",
    "trop_tot",
    "plafond_atteint",
    "destinataire_inconnu",
    "echec_envoi",
  ]),
});

export type MessageVerification = { type: typeAlerte; texte: string };

export const MESSAGE_ERREUR_GENERIQUE: MessageVerification = {
  type: "erreur",
  texte: "La vérification n'a pas abouti. Réessayez dans quelques instants.",
};

export const messageDeVerification = (
  resultat: z.infer<typeof resultatVerificationSchema>,
): MessageVerification => {
  switch (resultat.statut) {
    case "valide": {
      return {
        type: "succès",
        texte: "Adresse électronique vérifiée. Ouverture de PILOTE…",
      };
    }
    case "incorrect": {
      return {
        type: "erreur",
        texte:
          resultat.tentativesRestantes > 0
            ? `Le code saisi est incorrect. Il vous reste ${resultat.tentativesRestantes} essai${resultat.tentativesRestantes > 1 ? "s" : ""}.`
            : "Le code saisi est incorrect. Demandez un nouveau code.",
      };
    }
    case "expire": {
      return {
        type: "erreur",
        texte: "Ce code a expiré. Demandez un nouveau code.",
      };
    }
    case "tentatives_epuisees": {
      return {
        type: "erreur",
        texte:
          "Trop de codes erronés ont été saisis. Demandez un nouveau code.",
      };
    }
    case "aucun_code": {
      return {
        type: "erreur",
        texte:
          "Aucun code n'est valable pour cette connexion. Demandez un nouveau code.",
      };
    }
  }
};

export const messageDeRenvoi = (
  resultat: z.infer<typeof resultatRenvoiSchema>,
): MessageVerification => {
  switch (resultat.statut) {
    case "envoye": {
      return { type: "succès", texte: "Un nouveau code vous a été envoyé." };
    }
    case "trop_tot": {
      return {
        type: "info",
        texte:
          "Un code vient de vous être envoyé. Patientez une minute avant d'en demander un autre.",
      };
    }
    case "plafond_atteint": {
      return {
        type: "erreur",
        texte:
          "Vous avez demandé trop de codes pour cette connexion. Changez de mode de connexion ou reconnectez-vous.",
      };
    }
    case "echec_envoi": {
      return {
        type: "erreur",
        texte:
          "L'envoi du code a échoué. Réessayez dans quelques instants ou connectez-vous avec ProConnect.",
      };
    }
    case "destinataire_inconnu": {
      return MESSAGE_ERREUR_GENERIQUE;
    }
  }
};
