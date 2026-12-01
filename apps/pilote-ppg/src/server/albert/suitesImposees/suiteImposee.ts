import type { PiloteUITools } from "@/server/albert/PiloteUIMessage";

/**
 * Les suites que le code impose après un outil : une règle propre à l'outil
 * les décide et les rédige, l'interface les affiche en boutons quoi que fasse
 * le modèle. Sans dépendance serveur : l'interface et les evals les lisent.
 */

export const SUITES_IMPOSEES = "suites_imposees";

export type SuiteImposee = {
  /** Le bouton, et la demande renvoyée au clic. */
  label: string;
  /** Ce que lit le modèle, qui ne voit jamais le libellé : « le détail des PVA en cours ». */
  sujet: string;
};

export type SortieAvecSuitesImposees = { suites_imposees?: SuiteImposee[] };

export type RegleSuitesImposees<INPUT, OUTPUT> = (params: {
  input: INPUT;
  output: OUTPUT;
}) => Promise<SuiteImposee[]>;

/** Une règle par outil. `never` accepte toute règle : l'enveloppe ignore les types de l'outil. */
export type ReglesSuitesImposees = Partial<
  Record<keyof PiloteUITools, RegleSuitesImposees<never, never>>
>;

export function consigneSuitesImposees({
  suites,
}: {
  suites: SuiteImposee[];
}): string {
  return suites
    .map(
      ({ sujet }) =>
        `Une suite vers ${sujet} est affichée par l'interface : ne la propose pas toi-même.`,
    )
    .join(" ");
}
