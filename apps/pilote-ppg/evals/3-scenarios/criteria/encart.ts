import type { Evidence } from "../evidence";
import { OUTILS_ENCART } from "../evidence";
import { mechanical } from "../criterion";
import {
  checkEncartChantiers,
  checkMailleNommee,
  checkNoHtml,
  checkRestrictionEncart,
  checkShortCompanionText,
} from "../mechanicalChecks";

type ResultatChantiersEncart = {
  territoire_code: string;
  acces_restreint?: boolean;
  chantiers: {
    chantier: { id: string };
    ecart: number | null;
    niveau_de_confiance: string | null;
    synthese: unknown;
  }[];
};

type Encart = {
  type: "synthese" | "comparaison";
  markdown: string;
  donnees: {
    taux: { territoire_code: string }[];
    chantiers_en_retard: { resultats: ResultatChantiersEncart[] };
    chantiers_en_difficulte: { resultats: ResultatChantiersEncart[] };
  };
};

/**
 * Le dernier encart territorial rédigé avec ses données, s'il y en a un.
 * L'encart d'un chantier (PIL-1966) suit un autre gabarit : ces contrôles ne
 * s'y appliquent pas.
 */
function encartDe(evidence: Evidence): Encart | null {
  const encarts = evidence.toolResults
    .filter((result) => OUTILS_ENCART.includes(result.toolName))
    .map((result) => result.output as Partial<Encart>)
    .filter(
      (sortie): sortie is Encart =>
        sortie.donnees !== undefined &&
        (sortie.type === "synthese" || sortie.type === "comparaison"),
    );
  return encarts.at(-1) ?? null;
}

const resultatsDe = (encart: Encart): ResultatChantiersEncart[] => [
  ...encart.donnees.chantiers_en_retard.resultats,
  ...encart.donnees.chantiers_en_difficulte.resultats,
];

/** Ce que l'agent appelle autour d'un encart sans lire de données lui-même. */
const OUTILS_SANS_LECTURE = [
  ...OUTILS_ENCART,
  "search_territoires",
  "search_chantiers",
  "search_indicateurs",
  "proposer_suites",
];

/**
 * Le tour jugé ne livre qu'un encart : un tour qui lit aussi des données a
 * autre chose à écrire, et un encart d'un tour précédent ne compte pas.
 */
const encartSeul = (evidence: Evidence) =>
  evidence.toolCalls.some((call) => OUTILS_ENCART.includes(call.toolName)) &&
  evidence.toolCalls.every((call) =>
    OUTILS_SANS_LECTURE.includes(call.toolName),
  );

/**
 * À part d'`ENCART_CRITERIA` : il vaut aussi pour l'encart d'un chantier, que
 * les contrôles du gabarit territorial ne lisent pas.
 */
export const ENCART_COMPANION_TEXT_CRITERION = mechanical({
  id: "Encart — une phrase d'accompagnement",
  rule: "Rédiger : après un encart de synthèse ou de comparaison, une seule phrase, l'interface affiche le reste (PIL-2078)",
  applicable: encartSeul,
  check: (evidence) => checkShortCompanionText({ text: evidence.answer }),
});

/**
 * Les contrôles propres à l'encart (étape 4). Leurs identifiants commencent
 * par « Encart » : ils se rapportent à part du total N3, pour comparer les
 * grilles existantes à l'étape 3 à grille constante.
 */
export const ENCART_CRITERIA = [
  ENCART_COMPANION_TEXT_CRITERION,
  mechanical({
    id: "Encart — chantiers",
    rule: "Gabarit : chaque chantier avec son niveau de confiance et, en synthèse, son écart",
    applicable: (evidence) => encartDe(evidence) !== null,
    check: (evidence) => {
      const encart = encartDe(evidence) as Encart;
      return checkEncartChantiers({
        text: encart.markdown,
        chantiers: resultatsDe(encart).flatMap(
          (resultat) => resultat.chantiers,
        ),
        avecEcart: encart.type === "synthese",
      });
    },
  }),
  mechanical({
    id: "Encart — maille nommée",
    rule: "Gabarit : la maille du territoire est nommée correctement",
    applicable: (evidence) => encartDe(evidence)?.type === "synthese",
    check: (evidence) => {
      const encart = encartDe(evidence) as Encart;
      return checkMailleNommee({
        text: encart.markdown,
        territoireCode: encart.donnees.taux[0]?.territoire_code ?? "",
      });
    },
  }),
  mechanical({
    id: "Encart — restriction",
    rule: "Règle 6 : un commentaire masqué est dit non accessible, pas absent",
    applicable: (evidence) => encartDe(evidence) !== null,
    check: (evidence) => {
      const encart = encartDe(evidence) as Encart;
      return checkRestrictionEncart({
        text: encart.markdown,
        resultats: resultatsDe(encart),
      });
    },
  }),
  mechanical({
    id: "Encart — pas de HTML",
    rule: "Gabarit : aucune balise HTML dans l'encart",
    applicable: (evidence) => encartDe(evidence) !== null,
    check: (evidence) =>
      checkNoHtml({ text: (encartDe(evidence) as Encart).markdown }),
  }),
];
