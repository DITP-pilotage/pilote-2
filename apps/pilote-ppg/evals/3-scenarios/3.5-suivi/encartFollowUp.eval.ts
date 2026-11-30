import { PERSONNES, referenceDe } from "../../personnes";
import { scenarioEval } from "../scenarioEval";
import { FOLLOW_UP_CRITERIA } from "./followUp.criteria";
import { seedLongComments } from "./seedEncartFollowUp";

/**
 * Scénario « Questions de suivi après un encart » (PIL-2082). L'encart est
 * relu par le modèle à chaque étape et à chaque tour qui suit : ce qu'il en
 * garde doit suffire aux questions sur ses chiffres, et le reste (texte
 * complet d'un commentaire, personnes) doit rester à portée, relu dans
 * l'encart ou redemandé à un outil.
 *
 * CH-005 est en retard en Bretagne (écart −15), avec deux directeurs de
 * projet, un responsable local, un commentaire de synthèse et un commentaire
 * sur les données, tous deux allongés par `seedLongComments` pour que leur
 * résumé ne passe pas pour le texte. CH-006 y est en difficulté.
 *
 * Aucun outil n'est attendu : relire l'encart ou rappeler un outil sont deux
 * routes valables, seule la réponse est notée.
 */

const SYNTHESE_BRETAGNE = "Fais moi la synthèse de la Bretagne";
const SYNTHESE_CH005 = "Fais moi la synthèse du chantier CH-005 en Bretagne";
const COMPARAISON = "Compare la Bretagne et les Pays de la Loire";

const SCOPE = { territoires: ["REG-53"] };
const SCOPE_COMMENTAIRES = {
  territoires: ["REG-53"],
  chantiersCommentes: ["CH-005"],
};

scenarioEval({
  suite: "Questions de suivi après un encart",
  group: "suivi",
  criteria: FOLLOW_UP_CRITERIA,
  seedSupplementaire: seedLongComments,
  cases: [
    {
      history: [SYNTHESE_BRETAGNE],
      question: "Qui sont les directeurs de projet du CH-005 ?",
      reason: "personnes : l'encart les cite dans la fiche du chantier",
      truthScope: SCOPE,
      expectedPersons: [
        referenceDe(PERSONNES.directriceUrgences),
        referenceDe(PERSONNES.directeurUrgences),
      ],
      forbidden: ["clarify_with_choices"],
    },
    {
      history: [SYNTHESE_BRETAGNE],
      question: "Donne-moi en entier le commentaire de synthèse du CH-005",
      reason: "texte complet : l'encart n'en affiche qu'un résumé",
      truthScope: SCOPE,
      forbidden: ["clarify_with_choices"],
    },
    {
      history: [SYNTHESE_BRETAGNE],
      question: "Quel est le niveau de confiance du CH-006 ?",
      reason: "déjà connu : l'encart donne le niveau de confiance",
      truthScope: SCOPE,
      forbidden: ["clarify_with_choices"],
    },
    {
      history: [COMPARAISON],
      question: "Qui est le responsable local du CH-005 en Bretagne ?",
      reason:
        "personnes après une comparaison : l'encart ne cite pas toujours les personnes d'un chantier commun",
      truthScope: SCOPE,
      expectedPersons: [referenceDe(PERSONNES.responsableLocalBretagne)],
      forbidden: ["clarify_with_choices"],
    },
    {
      history: [SYNTHESE_CH005],
      question: "Donne-moi en entier le commentaire sur les données",
      reason:
        "texte complet après l'encart d'un chantier : il n'en affiche qu'un résumé",
      truthScope: SCOPE_COMMENTAIRES,
      forbidden: ["clarify_with_choices"],
    },
    {
      history: [SYNTHESE_CH005],
      question: "Quelle est la valeur d'avancement de son indicateur ?",
      reason: "déjà connu : l'encart du chantier donne les indicateurs",
      truthScope: { territoires: ["REG-53"], indicateurs: true },
      forbidden: ["clarify_with_choices"],
    },
  ],
});
