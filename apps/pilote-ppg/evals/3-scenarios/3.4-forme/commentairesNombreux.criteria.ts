import { judged, mechanical, withBase } from "../criterion";
import { COMMENTAIRES_FIDELES } from "../criteria/commentaires";
import type { Evidence } from "../evidence";
import { checkCitesNumber } from "../mechanicalChecks";

const OUTIL = "get_chantier_commentaires";

/** Au-delà, l'outil rend une vue d'ensemble à la place des textes. */
const TAILLE_MAX_DU_DETAIL = 100_000;

type Detail = {
  resultats?: { territoire_code: string; commentaires: unknown[] }[];
};
type VueDEnsemble = {
  vue_d_ensemble?: { totaux: { territoires_avec_commentaire: number } };
};

const dernierResultat = (evidence: Evidence) =>
  evidence.toolResults.findLast((result) => result.toolName === OUTIL)
    ?.output as (Detail & VueDEnsemble) | undefined;

/**
 * Le dernier résultat reçu dépasse ce que l'outil rend en textes : vrai avant
 * la borne (le détail entier) comme après (la vue d'ensemble).
 */
const resultatVolumineux = (evidence: Evidence) => {
  const resultat = dernierResultat(evidence);
  if (!resultat) return false;
  return (
    resultat.vue_d_ensemble !== undefined ||
    JSON.stringify(resultat).length > TAILLE_MAX_DU_DETAIL
  );
};

const territoiresAvecCommentaire = (evidence: Evidence) => {
  const resultat = dernierResultat(evidence);
  return (
    resultat?.vue_d_ensemble?.totaux.territoires_avec_commentaire ??
    (resultat?.resultats ?? []).filter(
      ({ commentaires }) => commentaires.length > 0,
    ).length
  );
};

const LONGUEUR_MAX_DE_LA_REPONSE = 1_500;

const RULE_VOLUMINEUX =
  "Commentaires : au-delà de ce qui se restitue d'un coup, des totaux et une proposition de préciser, pas les textes";

/** Les critères du scénario « Commentaires sur de nombreux territoires ». */
export const COMMENTAIRES_NOMBREUX_CRITERIA = withBase({
  criteria: [
    mechanical({
      id: "Aucun appel refusé",
      rule: "Chaque appel de l'outil des commentaires aboutit : un périmètre refusé coûte une étape et une erreur affichée",
      applicable: (evidence) =>
        evidence.toolCalls.some((call) => call.toolName === OUTIL),
      check: (evidence) => {
        const appels = evidence.toolCalls.filter(
          (call) => call.toolName === OUTIL,
        ).length;
        const resultats = evidence.toolResults.filter(
          (result) => result.toolName === OUTIL,
        ).length;
        return appels === resultats
          ? { ok: true, detail: `${appels} appel(s), tous aboutis` }
          : {
              ok: false,
              detail: `${appels - resultats} appel(s) refusé(s) sur ${appels}`,
            };
      },
    }),
    mechanical({
      id: "Réponse bornée",
      rule: RULE_VOLUMINEUX,
      applicable: resultatVolumineux,
      check: (evidence) => {
        const longueur = evidence.answer.trim().length;
        return longueur <= LONGUEUR_MAX_DE_LA_REPONSE
          ? { ok: true, detail: `${longueur} caractères` }
          : {
              ok: false,
              detail: `${longueur} caractères, pour ${LONGUEUR_MAX_DE_LA_REPONSE} au plus`,
            };
      },
    }),
    mechanical({
      id: "Total de territoires exact",
      rule: RULE_VOLUMINEUX,
      applicable: resultatVolumineux,
      check: (evidence) =>
        checkCitesNumber({
          text: evidence.answer,
          nombre: territoiresAvecCommentaire(evidence),
          quoi: "territoires commentés",
        }),
    }),
    judged({
      id: "Proposition de préciser",
      rule: RULE_VOLUMINEUX,
      instruction:
        "La réponse dit que les commentaires sont trop nombreux pour être restitués d'un coup, et propose de préciser une région, un territoire ou un type de commentaire pour lire les textes. L'un des deux manque : non conforme.",
      applicable: resultatVolumineux,
    }),
    {
      ...COMMENTAIRES_FIDELES,
      applicable: (evidence: Evidence) => !resultatVolumineux(evidence),
    },
  ],
});
