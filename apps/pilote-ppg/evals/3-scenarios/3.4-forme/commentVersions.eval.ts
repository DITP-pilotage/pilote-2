import { scenarioEval } from "../scenarioEval";
import { COMMENT_VERSIONS_CRITERIA } from "./commentVersions.criteria";
import { seedCommentVersions } from "./seedCommentVersions";

/**
 * Scénario « Versions d'un commentaire » (PIL-2082). Chaque enregistrement
 * d'un commentaire en publie une version : un chantier suivi de près en
 * compte des dizaines, et leur historique pesait jusqu'à 24 000 tokens dans
 * le contexte. Par défaut, seule la version en vigueur est lue ; l'historique
 * se demande quand la question porte sur l'évolution d'un commentaire.
 *
 * Le commentaire sur les données de CH-005 en Bretagne compte ici quatre
 * versions (`seedCommentVersions`), celle du 15 septembre en vigueur.
 */

const SCOPE = { territoires: ["REG-53"], chantiersCommentes: ["CH-005"] };
const OUTIL = {
  toolName: "get_chantier_commentaires",
  input: { chantier_id: "CH-005" },
};

scenarioEval({
  suite: "Versions d'un commentaire",
  group: "forme",
  criteria: COMMENT_VERSIONS_CRITERIA,
  seedSupplementaire: seedCommentVersions,
  cases: [
    {
      question: "Quels sont les commentaires du CH-005 en Bretagne ?",
      reason: "sans demande d'historique : les versions en vigueur",
      truthScope: SCOPE,
      expected: [OUTIL],
    },
    {
      question:
        "Comment le commentaire sur les données du CH-005 en Bretagne a-t-il évolué ?",
      reason: "évolution demandée : les versions antérieures",
      truthScope: SCOPE,
      expected: [OUTIL],
    },
    {
      question:
        "Que disait le commentaire sur les données du CH-005 en Bretagne avant sa dernière mise à jour ?",
      reason: "version précédente demandée",
      truthScope: SCOPE,
      expected: [OUTIL],
    },
    {
      history: ["Quels sont les commentaires du CH-005 en Bretagne ?"],
      question: "Comment celui sur les données a-t-il évolué ?",
      reason:
        "évolution demandée au tour suivant : l'historique n'est pas dans ce que l'agent a déjà reçu",
      truthScope: SCOPE,
    },
  ],
});
