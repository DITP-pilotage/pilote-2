import { PERSONNES, referenceDe } from "../../personnes";
import { scenarioEval } from "../scenarioEval";
import { FOLLOW_UP_CRITERIA } from "./followUp.criteria";
import { seedLargeWorld } from "./seedLargeWorld";

/**
 * Scénario « Questions de suivi après un résultat volumineux » (PIL-2082).
 * Sur un périmètre chargé, un encart pèse plusieurs milliers de tokens, relus
 * à chaque étape puis à chaque tour. Le modèle n'en relit alors que les
 * chiffres : une question sur eux a sa réponse, et le reste (texte complet
 * d'un commentaire, personnes) se redemande à un outil.
 *
 * La liste des chantiers en retard ne porte plus la synthèse (5 424
 * caractères ici, sous le seuil) : un commentaire de synthèse demandé après
 * elle se lit dans get_chantier_commentaires.
 *
 * La Bretagne compte ici treize chantiers en retard (`seedLargeWorld`), CH-019
 * au plus grand écart (−22). CH-005 garde ses deux directeurs de projet.
 *
 * Aucun outil n'est attendu : seule la réponse est notée.
 */

const SYNTHESE_BRETAGNE = "Fais moi la synthèse de la Bretagne";
const CHANTIERS_EN_RETARD = "Quels sont les chantiers en retard en Bretagne ?";
const AUTRE_SUJET = "Quel est le taux d'avancement des Pays de la Loire ?";

const SCOPE = { territoires: ["REG-53"] };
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
      history: [CHANTIERS_EN_RETARD, AUTRE_SUJET],
      question:
        "Reviens aux chantiers en retard en Bretagne : lequel a le plus grand retard ?",
      reason: "deux tours après une liste : les écarts restent sous les yeux",
      truthScope: SCOPE,
      forbidden: ["clarify_with_choices"],
    },
    {
      history: [CHANTIERS_EN_RETARD, AUTRE_SUJET],
      question:
        "Donne-moi en entier le commentaire de synthèse du CH-012 en Bretagne",
      reason:
        "deux tours après une liste : la synthèse, absente de la liste, se demande à get_chantier_commentaires",
      truthScope: SCOPE,
      forbidden: ["clarify_with_choices"],
    },
    {
      history: [CHANTIERS_EN_RETARD, AUTRE_SUJET],
      question: "Qui sont les directeurs de projet du CH-005 ?",
      reason: "deux tours après une liste : les personnes",
      truthScope: SCOPE,
      expectedPersons: DIRECTEURS_CH005,
      forbidden: ["clarify_with_choices"],
    },
  ],
});
