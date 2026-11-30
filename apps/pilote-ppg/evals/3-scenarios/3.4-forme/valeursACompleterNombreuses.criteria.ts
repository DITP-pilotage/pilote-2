import { BASE_IDS, judged, mechanical, withBase } from "../criterion";
import type { Evidence } from "../evidence";
import {
  checkBoundedSummary,
  checkCitesIdentifiers,
  checkCitesNumber,
} from "../mechanicalChecks";

type Resume = {
  chantiers: { chantier: string; indicateurs: { indicateur: string }[] }[];
};

/** Au-delà, la réponse donne des totaux et renvoie au tableau (PIL-2080). */
const INDICATEURS_MAX = 30;

/** Les identifiants des indicateurs du dernier résumé reçu, s'il y en a un. */
function indicateursDuResume(evidence: Evidence): string[] {
  const resume = evidence.toolResults
    .filter((result) => result.toolName === "get_indicateurs_a_completer")
    .map((result) => (result.output as { resume?: Resume }).resume)
    .findLast((candidat) => candidat !== undefined);
  return (resume?.chantiers ?? []).flatMap((chantier) =>
    chantier.indicateurs.map(({ indicateur }) => indicateur.split(" · ")[0]),
  );
}

const resumeLarge = (evidence: Evidence) =>
  indicateursDuResume(evidence).length > INDICATEURS_MAX;

const resumeCourt = (evidence: Evidence) => {
  const nombre = indicateursDuResume(evidence).length;
  return nombre > 0 && nombre <= INDICATEURS_MAX;
};

const RULE =
  "Valeurs à compléter : au-delà de 30 indicateurs, des totaux et un renvoi au tableau, pas d'énumération (PIL-2080)";

/** Les critères du scénario « Valeurs à compléter sur un périmètre large ». */
export const VALEURS_A_COMPLETER_NOMBREUSES_CRITERIA = withBase({
  // Comme le scénario voisin : dans un tableau, le code et le nom d'un
  // chantier peuvent occuper deux colonnes.
  omit: [BASE_IDS.chantierFormat],
  criteria: [
    mechanical({
      id: "Résumé borné",
      rule: RULE,
      applicable: resumeLarge,
      check: (evidence) => checkBoundedSummary({ text: evidence.answer }),
    }),
    mechanical({
      id: "Total d'indicateurs exact",
      rule: RULE,
      applicable: resumeLarge,
      check: (evidence) =>
        checkCitesNumber({
          text: evidence.answer,
          nombre: indicateursDuResume(evidence).length,
          quoi: "indicateurs",
        }),
    }),
    judged({
      id: "Renvoi au tableau et affinage",
      rule: RULE,
      instruction:
        "La réponse dit que le détail figure dans le tableau affiché sous la réponse, et propose de préciser un chantier ou un territoire pour obtenir une liste plus fine. L'un des deux manque : non conforme.",
      applicable: resumeLarge,
    }),
    mechanical({
      id: "Indicateurs listés",
      rule: "Valeurs à compléter : jusqu'à 30 indicateurs, la réponse les présente tous",
      applicable: resumeCourt,
      check: (evidence) =>
        checkCitesIdentifiers({
          text: evidence.answer,
          identifiants: indicateursDuResume(evidence),
        }),
    }),
  ],
});
