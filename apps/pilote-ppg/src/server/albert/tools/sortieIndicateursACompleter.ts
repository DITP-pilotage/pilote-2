import type { JSONValue } from "ai";
import type { ClarifyWithChoicesOutput } from "@/server/albert/tools/clarifyWithChoices";
import type {
  LigneACompleter,
  Motif,
} from "@/server/albert/tools/indicateursACompleter";
import {
  countIndicateurs,
  MAX_SUMMARY_INDICATEURS,
  type IndicateursACompleterTotals,
  type ResumeIndicateursACompleter,
} from "@/server/albert/tools/resumeIndicateursACompleter";
import type { ChampsAcces } from "@/server/albert/tools/socleValeursIndicateurs";

/**
 * La sortie de `get_indicateurs_a_completer` et ce qu'en lit le modèle. Sans
 * dépendance serveur : l'interface l'importe pour afficher la réponse brute.
 */

const CONSIGNE_PRECISION =
  "Les choix sont affichés à l'utilisateur, et ta réponse s'arrête là. À son message suivant, il répond par l'un des choix (« Valeurs d'avancement non à jour », « Valeurs initiales et cibles manquantes »…) : rappelle alors get_indicateurs_a_completer avec les motifs qu'il nomme.";

const CONSIGNE_TABLEAU =
  "Le détail par territoire est affiché dans un tableau sous ta réponse. Termine ta réponse par une phrase qui y renvoie.";

const TRUNCATED_SUMMARY_INSTRUCTION = `Plus de ${MAX_SUMMARY_INDICATEURS} indicateurs sont concernés : tu n'en reçois que les totaux, et le tableau affiché sous ta réponse les détaille tous. Donne le périmètre, le nombre de chantiers et d'indicateurs concernés, puis, pour chaque motif de \`par_motif\`, son nombre d'indicateurs et son nombre de territoires par maille. N'énumère ni chantier ni indicateur. Termine par une phrase qui renvoie au tableau du détail et propose de préciser un chantier ou un territoire pour une liste plus fine.`;

/**
 * Au-delà, le détail ne transite plus en entier dans le message : 14 000
 * lignes pesaient 3,5 Mo dans le flux de la réponse, puis dans la conversation
 * enregistrée (PIL-2080).
 */
export const MAX_DETAIL_ROWS = 800;

const formatNumber = (value: number) => value.toLocaleString("fr-FR");

const truncatedDetailInstruction = ({
  lignes_total,
}: {
  lignes_total: number;
}) =>
  `Le tableau n'affiche que les ${formatNumber(MAX_DETAIL_ROWS)} premières lignes sur ${formatNumber(lignes_total)} : dis-le, et propose de préciser un chantier ou un territoire pour obtenir le détail complet.`;

export type DetailIndicateursACompleter = {
  motifs: Motif[];
  jalon?: number;
  perimetre: string;
  lignes: LigneACompleter[];
  /** Le nombre de lignes avant la borne, quand `lignes` est tronqué. */
  lignes_total?: number;
};

type ClarificationRenvoyee = ChampsAcces & {
  clarification: ClarifyWithChoicesOutput;
};

type DonneesRenvoyees = ChampsAcces & {
  resume: ResumeIndicateursACompleter;
  detail: DetailIndicateursACompleter;
  /** Présent quand le résumé dépasse `MAX_SUMMARY_INDICATEURS`. */
  totaux?: IndicateursACompleterTotals;
};

export type GetIndicateursACompleterOutput =
  ClarificationRenvoyee | DonneesRenvoyees | ChampsAcces;

function estClarification(
  output: GetIndicateursACompleterOutput,
): output is ClarificationRenvoyee {
  return "clarification" in output;
}

function contientDesDonnees(
  output: GetIndicateursACompleterOutput,
): output is DonneesRenvoyees {
  return "resume" in output;
}

/** Ce que lit le modèle est une demande de précision, sans donnée. */
export function isPrecisionRequest({ value }: { value: JSONValue }): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "precision_demandee" in value &&
    value.precision_demandee === true
  );
}

export function indicateursACompleterVersModele({
  output,
}: {
  output: GetIndicateursACompleterOutput;
}): { type: "json"; value: JSONValue } {
  if (estClarification(output)) {
    const { clarification: _clarification, ...champsAcces } = output;
    return {
      type: "json",
      value: {
        precision_demandee: true,
        consigne: CONSIGNE_PRECISION,
        ...champsAcces,
      },
    };
  }
  if (contientDesDonnees(output)) {
    const { resume, detail, totaux, ...champsAcces } = output;
    const truncatedDetail =
      detail.lignes_total === undefined
        ? []
        : [truncatedDetailInstruction({ lignes_total: detail.lignes_total })];

    if (countIndicateurs(resume) > MAX_SUMMARY_INDICATEURS) {
      const { chantiers, ...entete } = resume;
      return {
        type: "json",
        value: {
          ...entete,
          resume_tronque: true,
          // Une conversation enregistrée avant la borne n'a pas de totaux.
          totaux: totaux ?? {
            chantiers: chantiers.length,
            indicateurs: countIndicateurs(resume),
          },
          consigne: [TRUNCATED_SUMMARY_INSTRUCTION, ...truncatedDetail].join(
            " ",
          ),
          ...champsAcces,
        },
      };
    }

    return {
      type: "json",
      value: {
        ...resume,
        ...(resume.chantiers.length > 0 && {
          consigne: [CONSIGNE_TABLEAU, ...truncatedDetail].join(" "),
        }),
        ...champsAcces,
      },
    };
  }
  return { type: "json", value: output };
}
