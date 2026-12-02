import { scenarioEval } from "../scenarioEval";
import { NATIONAL_CHANTIER_ID } from "../3.6-personnes/seedNationalChantier";
import { COMMENTAIRES_NOMBREUX_CRITERIA } from "./commentairesNombreux.criteria";
import { seedCommentairesNombreux } from "./seedCommentairesNombreux";

/**
 * Scénario « Commentaires d'un chantier sur de nombreux territoires ».
 *
 * Le chantier semé est commenté sur 18 régions et 101 départements, deux
 * textes par territoire. « Toutes les régions » se lit en un appel et se
 * synthétise ; « tous les départements » dépasse ce qui se restitue d'un
 * coup : la réponse attendue est le message qui demande de préciser le
 * périmètre (PIL-2104), et une précision donnée ensuite se lit sans détour.
 */

const TOUS_LES_DEPARTEMENTS = `Quels sont les commentaires du ${NATIONAL_CHANTIER_ID} dans tous les départements ?`;

const commentairesSur = (perimetre: Record<string, unknown>) => ({
  toolName: "get_chantier_commentaires",
  input: { chantier_id: NATIONAL_CHANTIER_ID, perimetre },
});

scenarioEval({
  suite: "Commentaires d'un chantier sur de nombreux territoires",
  group: "forme",
  criteria: COMMENTAIRES_NOMBREUX_CRITERIA,
  seedSupplementaire: seedCommentairesNombreux,
  cases: [
    {
      question: `Synthétise les commentaires du ${NATIONAL_CHANTIER_ID} dans toutes les régions`,
      reason: "Les 18 régions : un appel, des textes à synthétiser",
      truthScope: { territoires: ["REG-53"] },
      expected: [commentairesSur({ type: "TOUTES_REGIONS" })],
    },
    {
      question: TOUS_LES_DEPARTEMENTS,
      reason:
        "Les 101 départements : trop de textes, le message qui demande de préciser le périmètre",
      truthScope: { territoires: ["REG-53"] },
      expected: [commentairesSur({ type: "TOUS_DEPARTEMENTS" })],
    },
    {
      history: [TOUS_LES_DEPARTEMENTS],
      question: "En Bretagne et ses départements",
      reason:
        "Une précision proposée par le message : la région et ses départements, en un appel",
      truthScope: { territoires: ["REG-53"] },
      expected: [
        commentairesSur({
          type: "REGION_ET_SES_DEPARTEMENTS",
          region_code: "REG-53",
        }),
      ],
    },
    {
      question: `Quels sont les commentaires sur les données du ${NATIONAL_CHANTIER_ID} en Bretagne ?`,
      reason: "CAS NÉGATIF : une région, les textes restent restitués",
      truthScope: { territoires: ["REG-53"] },
      expected: [
        commentairesSur({ type: "SELECTION", territoire_codes: ["REG-53"] }),
      ],
    },
  ],
});
