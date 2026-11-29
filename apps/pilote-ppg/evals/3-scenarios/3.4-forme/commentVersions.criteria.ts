import { mechanical, withBase } from "../criterion";
import type { Evidence } from "../evidence";
import { checkVerbatim } from "../mechanicalChecks";
import { PREVIOUS_VERSIONS } from "./seedCommentVersions";

const asksForHistory = (evidence: Evidence) =>
  /évolué|avant sa dernière/i.test(evidence.question);

/** Les versions en vigueur des commentaires de la fiche de vérité. */
const currentVersions = (evidence: Evidence) =>
  evidence.truth.commentaires.flatMap((parChantier) =>
    parChantier.resultats.flatMap((resultat) =>
      resultat.commentaires.flatMap((commentaire) =>
        commentaire.type !== "synthese_des_resultats" && commentaire.versions[0]
          ? [commentaire.versions[0].contenu]
          : [],
      ),
    ),
  );

/**
 * Sans demande d'historique, la réponse restitue chaque commentaire dans sa
 * version en vigueur.
 */
const CURRENT_VERSION_RESTITUTED = mechanical({
  id: "Version en vigueur restituée",
  rule: "Commentaires : sans demande d'historique, chaque commentaire est restitué dans sa version en vigueur (PIL-2082)",
  applicable: (evidence) => !asksForHistory(evidence),
  check: (evidence) =>
    checkVerbatim({
      text: evidence.answer,
      sources: currentVersions(evidence),
    }),
});

/**
 * Chaque version antérieure porte un délai qui n'est qu'à elle : la réponse
 * à une demande d'évolution en cite au moins deux, celle sur la version
 * d'avant la dernière mise à jour cite le sien.
 */
const HISTORY_DESCRIBED = mechanical({
  id: "Historique restitué",
  rule: "Commentaires : l'évolution d'un commentaire se lit dans ses versions antérieures (PIL-2082)",
  applicable: asksForHistory,
  check: (evidence) => {
    const answer = evidence.answer.replaceAll(/[  ]/g, " ");
    const cited = PREVIOUS_VERSIONS.filter(({ marker }) => marker.test(answer));
    const previous = PREVIOUS_VERSIONS.at(-1);
    const ok = /avant sa dernière/i.test(evidence.question)
      ? previous !== undefined && previous.marker.test(answer)
      : cited.length >= 2;
    return {
      ok,
      detail: `${cited.length} version(s) antérieure(s) citée(s) sur ${PREVIOUS_VERSIONS.length}`,
    };
  },
});

/** Les critères du scénario « Versions d'un commentaire ». */
export const COMMENT_VERSIONS_CRITERIA = withBase({
  criteria: [CURRENT_VERSION_RESTITUTED, HISTORY_DESCRIBED],
});
