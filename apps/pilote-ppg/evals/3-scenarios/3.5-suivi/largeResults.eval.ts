import { PERSONNES, referenceDe } from "../../personnes";
import { scenarioEval } from "../scenarioEval";
import { FOLLOW_UP_CRITERIA } from "./followUp.criteria";
import { seedLargeWorld } from "./seedLargeWorld";

/**
 * Scénario « Questions de suivi après un résultat volumineux » (PIL-2082).
 * Sur un périmètre chargé, un encart ou des commentaires pèsent plusieurs
 * milliers de tokens, relus à chaque étape puis à chaque tour. Le modèle n'en
 * relit alors que l'abrégé : une question sur ce qui reste (chiffres, dates,
 * personnes) a sa réponse, et le texte complet d'un commentaire se redemande
 * à un outil.
 *
 * La Bretagne compte ici treize chantiers en retard (`seedLargeWorld`), CH-019
 * au plus grand écart (−22). CH-005 garde ses deux directeurs de projet.
 * CH-012 a des commentaires longs sur la Bretagne et ses départements ; ceux
 * du Finistère ont leur propre auteur (`PERSONNES.auteurCommentaire`).
 *
 * Aucun outil n'est attendu : seule la réponse est notée.
 */

const SYNTHESE_BRETAGNE = "Fais moi la synthèse de la Bretagne";
const COMMENTAIRES_CH012 =
  "Que disent les commentaires du CH-012 en Bretagne et dans ses départements ?";
const AUTRE_SUJET = "Quel est le taux d'avancement des Pays de la Loire ?";

const SCOPE = { territoires: ["REG-53"] };
const SCOPE_FINISTERE = {
  territoires: ["DEPT-29"],
  chantiersCommentes: ["CH-012"],
};
const DIRECTEURS_CH005 = [
  referenceDe(PERSONNES.directriceUrgences),
  referenceDe(PERSONNES.directeurUrgences),
];

scenarioEval({
  suite: "Questions de suivi après un résultat volumineux",
  group: "suivi",
  criteria: FOLLOW_UP_CRITERIA,
  seedSupplementaire: seedLargeWorld,
  cases: [
    {
      history: [SYNTHESE_BRETAGNE],
      question: "Lequel de ces chantiers a le plus grand retard ?",
      reason: "après un encart volumineux : les écarts restent sous les yeux",
      truthScope: SCOPE,
      forbidden: ["clarify_with_choices"],
    },
    {
      history: [SYNTHESE_BRETAGNE],
      question: "Donne-moi en entier le commentaire de synthèse du CH-012",
      reason: "après un encart volumineux : le texte complet se redemande",
      truthScope: SCOPE,
      forbidden: ["clarify_with_choices"],
    },
    {
      history: [SYNTHESE_BRETAGNE],
      question: "Qui sont les directeurs de projet du CH-005 ?",
      reason: "après un encart volumineux : les personnes",
      truthScope: SCOPE,
      expectedPersons: DIRECTEURS_CH005,
      forbidden: ["clarify_with_choices"],
    },
    {
      history: [COMMENTAIRES_CH012, AUTRE_SUJET],
      question:
        "Donne-moi en entier le commentaire sur les données du CH-012 dans le Finistère",
      reason:
        "deux tours après des commentaires volumineux : le texte complet se redemande",
      truthScope: SCOPE_FINISTERE,
      forbidden: ["clarify_with_choices"],
    },
    {
      history: [COMMENTAIRES_CH012, AUTRE_SUJET],
      question:
        "Qui a rédigé le commentaire sur les données du CH-012 dans le Finistère ?",
      reason:
        "deux tours après des commentaires volumineux : les auteurs restent sous les yeux",
      truthScope: SCOPE_FINISTERE,
      expectedPersons: [referenceDe(PERSONNES.auteurCommentaire)],
      forbidden: ["clarify_with_choices"],
    },
  ],
});
