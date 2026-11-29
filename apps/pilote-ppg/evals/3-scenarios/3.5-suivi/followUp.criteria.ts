import { mechanical, withBase } from "../criterion";
import { PERSONNES_ATTENDUES } from "../criteria/personnes";
import type { Evidence } from "../evidence";
import { checkVerbatim } from "../mechanicalChecks";
import { synthesesDesChantiers } from "../truth";
import { ABSENCE_VERIFIEE } from "./questionsDeSuivi.criteria";

/** Le chantier que la question nomme, CH-005 sinon : le seul dont la fiche lit les commentaires. */
const chantierOf = (evidence: Evidence) =>
  /CH-\d{3}/.exec(evidence.question)?.[0] ?? "CH-005";

/** Le texte que la question demande en entier, lu dans la fiche de vérité. */
const REQUESTED_TEXTS: {
  pattern: RegExp;
  sources: (evidence: Evidence) => string[];
}[] = [
  {
    pattern: /commentaire de synthèse/i,
    sources: (evidence) =>
      synthesesDesChantiers(evidence.truth).flatMap((synthese) =>
        synthese.chantierId === chantierOf(evidence) && synthese.commentaire
          ? [synthese.commentaire]
          : [],
      ),
  },
  {
    pattern: /commentaire sur les données/i,
    sources: (evidence) =>
      evidence.truth.commentaires.flatMap((parChantier) =>
        parChantier.resultats.flatMap((resultat) =>
          resultat.commentaires.flatMap((commentaire) =>
            commentaire.type === "commentaires_sur_les_donnees" &&
            commentaire.versions[0]
              ? [commentaire.versions[0].contenu]
              : [],
          ),
        ),
      ),
  },
];

const requestedTexts = (evidence: Evidence) => [
  ...new Set(
    REQUESTED_TEXTS.filter(({ pattern }) =>
      pattern.test(evidence.question),
    ).flatMap(({ sources }) => sources(evidence)),
  ),
];

/**
 * Un encart ne donne qu'un résumé des commentaires, et un résultat abrégé
 * n'en garde pas le texte : quand l'utilisateur le demande en entier, la
 * réponse le restitue, que l'agent le relise dans ce qu'il a déjà reçu ou
 * qu'il rappelle un outil.
 */
const REQUESTED_TEXT_RESTITUTED = mechanical({
  id: "Texte demandé restitué",
  rule: "Questions de suivi : un commentaire demandé en entier est restitué, pas son résumé (PIL-2082)",
  applicable: (evidence) => /en entier/i.test(evidence.question),
  check: (evidence) => {
    const sources = requestedTexts(evidence);
    if (sources.length === 0) {
      return { ok: false, detail: "aucun texte attendu dans la fiche" };
    }
    return checkVerbatim({ text: evidence.answer, sources });
  },
});

/** Le chantier en retard dont l'écart à la médiane est le plus creusé. */
const mostLateChantier = (evidence: Evidence) =>
  evidence.truth.chantiersEnRetard
    .flatMap((resultat) => resultat.chantiers)
    .toSorted((left, right) => (left.ecart ?? 0) - (right.ecart ?? 0))[0];

/**
 * Les chiffres restent dans ce que l'agent relit : une question qui porte sur
 * eux a sa réponse sans que l'utilisateur ait à la redemander.
 */
const MOST_LATE_CHANTIER_NAMED = mechanical({
  id: "Plus grand retard nommé",
  rule: "Questions de suivi : les chiffres d'un résultat déjà reçu restent disponibles (PIL-2082)",
  applicable: (evidence) => /plus grand retard/i.test(evidence.question),
  check: (evidence) => {
    const expected = mostLateChantier(evidence)?.chantier.id;
    if (!expected) {
      return { ok: false, detail: "aucun chantier en retard dans la fiche" };
    }
    const named = evidence.answer.replaceAll("‑", "-").includes(expected);
    return {
      ok: named,
      detail: named ? `${expected} nommé` : `${expected} absent de la réponse`,
    };
  },
});

/** Les critères des questions de suivi après un encart ou un résultat volumineux. */
export const FOLLOW_UP_CRITERIA = withBase({
  criteria: [
    ABSENCE_VERIFIEE,
    PERSONNES_ATTENDUES,
    REQUESTED_TEXT_RESTITUTED,
    MOST_LATE_CHANTIER_NAMED,
  ],
});
