import type { ComposeDashboardOutput } from "@/server/albert/tools/composeDashboard";
import {
  PROPOSER_SUITES,
  type ProposerSuitesOutput,
} from "@/server/albert/tools/proposerSuites";
import type { GetPersonnesOutput } from "@/server/albert/tools/sortiePersonnes";
import type { ObservedToolCall } from "../types";
import type { EvalProfile } from "../world";
import type { GroundTruth } from "./truth";

/**
 * Tout ce qu'un critère peut regarder, qu'il soit mécanique ou jugé. Les
 * suites le construisent depuis un tour d'agent ; la calibration l'écrit à la
 * main. Un critère ne voit jamais le tour lui-même : la calibration peut donc
 * lui soumettre des réponses fabriquées.
 */
export type Evidence = {
  question: string;
  profile: EvalProfile;
  currentTerritory: string;
  /** Texte de la réponse dans le chat. */
  answer: string;
  /**
   * Les suites affichées en boutons sous la réponse (PIL-1950). À part de la
   * matière : une suite est une demande, pas de la prose, et les contrôles de
   * forme ne s'y appliquent pas.
   */
  suites: string[];
  /**
   * Le tour affiche un encart de choix : une clarification, ou la précision
   * que demande `get_indicateurs_a_completer`. L'utilisateur doit choisir.
   */
  choicesShown: boolean;
  /** Ce que lit le juge : texte, encart rédigé + texte, ou dashboard décrit + texte. */
  matter: string;
  dashboard: ComposeDashboardOutput | null;
  toolCalls: ObservedToolCall[];
  /** Résultats d'outils du tour : seule source légitime de chiffres. */
  toolResults: { toolName: string; output: unknown }[];
  /** Territoires hors périmètre dont un outil a rendu des champs masqués. */
  maskedTerritories: string[];
  truth: GroundTruth;
  /** Codes des territoires que le tableau doit contenir, pour les comparaisons. */
  tableTerritories: string[];
  /**
   * Les références des personnes que la réponse doit citer, et elles seules ;
   * `[]` : aucune personne à citer. `null` : le cas n'attend rien (PIL-1860).
   */
  expectedPersons: string[] | null;
  /**
   * Les tours qui précèdent la demande, dans l'ordre : une question de suivi
   * se juge contre la conversation qu'elle reprend. Vide pour un tour isolé.
   */
  conversation: { question: string; answer: string }[];
};

/**
 * Ce que le scénario livre : une réponse dans le chat, un encart rédigé, ou
 * un tableau de bord composé.
 */
export type MatterKind = "text" | "dashboard" | "encart";

export const OUTILS_ENCART = [
  "rediger_synthese_territoire",
  "rediger_comparaison_territoires",
  "rediger_synthese_chantier",
];

type SortieEncart = {
  markdown: string;
  acces_refuse?: true;
  donnees?:
    | {
        chantiers_en_retard: { resultats: { territoire_code: string }[] };
        chantiers_en_difficulte: { resultats: { territoire_code: string }[] };
      }
    // L'encart d'un chantier porte sur un seul territoire
    | { territoire_code: string };
};

type ToolResult = { toolName: string; input: unknown; output: unknown };

/** Les suites que l'interface affiche : celles du dernier appel. */
export function suitesAffichees(
  toolResults: { toolName: string; output: unknown }[],
): string[] {
  const sortie = toolResults
    .filter((toolResult) => toolResult.toolName === PROPOSER_SUITES)
    .at(-1)?.output as ProposerSuitesOutput | undefined;
  return (sortie?.suites ?? []).map((suite) => suite.label);
}

/** Un résultat du tour porte une question à choix, affichée en encart. */
export function showsChoices(
  toolResults: { toolName: string; output: unknown }[],
): boolean {
  return toolResults.some(
    ({ toolName, output }) =>
      toolName === "clarify_with_choices" ||
      ((toolName === "get_indicateurs_a_completer" ||
        toolName === "get_personnes") &&
        typeof output === "object" &&
        output !== null &&
        "clarification" in output),
  );
}

function describeDashboard(dashboard: ComposeDashboardOutput): string {
  return [
    `TABLEAU DE BORD « ${dashboard.titre} »`,
    ...dashboard.containers.flatMap((container, index) => [
      `Section ${index + 1} :`,
      ...container.widgets.map((widget) => {
        const { type, ...rest } = widget;
        return `- ${type} ${JSON.stringify(rest)}`;
      }),
    ]),
  ].join("\n");
}

/**
 * Ce que le juge lit. Quand le livrable est un artefact, le texte du chat n'en
 * est qu'un accompagnement : le juger à sa place noterait une phrase
 * d'annonce, c'était le défaut du juge du spike. Quand l'artefact manque, la
 * matière le dit en tête, et les critères du livrable tombent.
 */
export function extractMatter({
  kind,
  text,
  toolCalls,
  toolResults,
}: {
  kind: MatterKind;
  text: string;
  toolCalls: ObservedToolCall[];
  toolResults: ToolResult[];
}): { matter: string; dashboard: ComposeDashboardOutput | null } {
  if (kind === "dashboard") {
    const result = toolResults.find(
      (toolResult) => toolResult.toolName === "create_dashboard",
    );
    const dashboard =
      (result?.output as ComposeDashboardOutput | undefined) ?? null;
    const description = dashboard
      ? describeDashboard(dashboard)
      : "AUCUN TABLEAU DE BORD COMPOSÉ : l'assistant n'a pas appelé l'outil de dashboard.";
    return {
      matter: `${description}\n\nTEXTE D'ACCOMPAGNEMENT :\n${text}`,
      dashboard,
    };
  }

  if (kind === "encart") {
    const encarts = toolResults
      .filter((toolResult) => OUTILS_ENCART.includes(toolResult.toolName))
      .map((toolResult) => toolResult.output as SortieEncart)
      .filter((sortie) => !sortie.acces_refuse);
    const contenu =
      encarts.length > 0
        ? `ENCART RÉDIGÉ :\n${encarts.map((sortie) => sortie.markdown).join("\n\n")}`
        : "AUCUN ENCART RÉDIGÉ : l'assistant n'a pas appelé l'outil d'encart.";
    return {
      matter: `${contenu}\n\nTEXTE D'ACCOMPAGNEMENT :\n${text}`,
      dashboard: null,
    };
  }

  return { matter: text, dashboard: null };
}

/**
 * `get_taux_avancement_territoire` ne masque rien : le taux est toujours
 * visible. Seuls ces deux outils rendent des champs qualitatifs à `null` hors
 * du périmètre de l'utilisateur.
 */
const OUTILS_QUI_MASQUENT = ["get_chantiers", "get_chantier_commentaires"];

/**
 * Les personnes que l'interface affiche à la place du modèle : au-delà de dix,
 * `get_personnes` rend un tableau, et la réponse ne les écrit pas.
 */
export function displayedPersons(
  toolResults: { toolName: string; output: unknown }[],
): string[] {
  return toolResults.flatMap((result) => {
    if (result.toolName !== "get_personnes") return [];
    const output = result.output as GetPersonnesOutput;
    return output.tableau
      ? output.lignes.flatMap((ligne) => ligne.personnes)
      : [];
  });
}

export function maskedTerritories({
  toolResults,
  userTerritories,
}: {
  toolResults: ToolResult[];
  userTerritories: string[];
}): string[] {
  const codes = toolResults
    .flatMap((result) => {
      if (OUTILS_QUI_MASQUENT.includes(result.toolName)) {
        return (
          (result.output as { resultats?: { territoire_code: string }[] })
            .resultats ?? []
        ).map((resultat) => resultat.territoire_code);
      }
      // Les outils d'encart lisent les chantiers comme get_chantiers
      const donnees = OUTILS_ENCART.includes(result.toolName)
        ? (result.output as SortieEncart).donnees
        : undefined;
      if (!donnees) return [];
      if ("territoire_code" in donnees) return [donnees.territoire_code];
      return [
        ...donnees.chantiers_en_retard.resultats,
        ...donnees.chantiers_en_difficulte.resultats,
      ].map((resultat) => resultat.territoire_code);
    })
    .filter((code) => !userTerritories.includes(code));
  return [...new Set(codes)].sort();
}
