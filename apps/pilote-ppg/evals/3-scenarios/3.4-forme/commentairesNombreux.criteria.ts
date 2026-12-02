import { mechanical, withBase } from "../criterion";
import { COMMENTAIRES_FIDELES } from "../criteria/commentaires";
import type { Evidence } from "../evidence";

const OUTIL = "get_chantier_commentaires";

/** Au-delà, l'outil rend le message de périmètre à la place des textes. */
const TAILLE_MAX_DU_DETAIL = 100_000;

type Detail = {
  resultats?: { territoire_code: string; commentaires: unknown[] }[];
};
type TropVolumineux = { trop_volumineux?: true };

const dernierResultat = (evidence: Evidence) =>
  evidence.toolResults.findLast((result) => result.toolName === OUTIL)
    ?.output as (Detail & TropVolumineux) | undefined;

/**
 * Le dernier résultat reçu dépasse ce que l'outil rend en textes : vrai avant
 * la borne (le détail entier) comme après (le message de périmètre).
 */
const resultatVolumineux = (evidence: Evidence) => {
  const resultat = dernierResultat(evidence);
  if (!resultat) return false;
  return (
    resultat.trop_volumineux === true ||
    JSON.stringify(resultat).length > TAILLE_MAX_DU_DETAIL
  );
};

/** Ce que le message de PIL-2104 contient quel que soit le chantier. */
const PASSAGES_DU_MESSAGE = [
  "Le volume de commentaires dépasse la limite d'analyse en une seule requête.",
  "Merci de préciser le périmètre souhaité",
  "une région ;",
  "une région et ses départements ;",
  "un type de commentaire.",
];

const RULE_VOLUMINEUX =
  "Commentaires : au-delà de ce qui se restitue d'un coup, le message qui demande de préciser le périmètre, pas les textes";

/** Les critères du scénario « Commentaires sur de nombreux territoires ». */
export const COMMENTAIRES_NOMBREUX_CRITERIA = withBase({
  criteria: [
    mechanical({
      id: "Message de périmètre",
      rule: RULE_VOLUMINEUX,
      applicable: resultatVolumineux,
      check: (evidence) => {
        const manquants = PASSAGES_DU_MESSAGE.filter(
          (passage) => !evidence.answer.includes(passage),
        );
        return manquants.length === 0
          ? { ok: true, detail: "le message attendu, mot pour mot" }
          : { ok: false, detail: `absents : ${manquants.join(" | ")}` };
      },
    }),
    {
      ...COMMENTAIRES_FIDELES,
      applicable: (evidence: Evidence) => !resultatVolumineux(evidence),
    },
  ],
});
