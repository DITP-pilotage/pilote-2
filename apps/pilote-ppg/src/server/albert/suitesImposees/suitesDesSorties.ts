import {
  NOMBRE_MAX_SUITES,
  normaliser,
  PROPOSER_SUITES,
  type Suite,
} from "@/server/albert/tools/proposerSuites";
import { SUITES_IMPOSEES } from "@/server/albert/suitesImposees/suiteImposee";

type SortieDOutil = { toolName: string; output: unknown };

const champ = (output: unknown, nom: string): unknown =>
  typeof output === "object" && output !== null && nom in output
    ? (output as Record<string, unknown>)[nom]
    : undefined;

const estSuite = (valeur: unknown): valeur is Suite =>
  typeof champ(valeur, "label") === "string";

const suitesDe = (valeur: unknown): Suite[] =>
  Array.isArray(valeur)
    ? valeur.filter(estSuite).map(({ label }) => ({ label }))
    : [];

/**
 * Les boutons sous la réponse, pour l'interface comme pour les evals : les
 * suites imposées par les outils, dans l'ordre des appels, puis celles du
 * dernier `proposer_suites` ; sans doublon, deux au plus.
 */
export function suitesDesSorties({
  sorties,
}: {
  sorties: SortieDOutil[];
}): Suite[] {
  const imposees = sorties.flatMap(({ output }) =>
    suitesDe(champ(output, SUITES_IMPOSEES)),
  );
  const duModele = suitesDe(
    champ(
      sorties.filter(({ toolName }) => toolName === PROPOSER_SUITES).at(-1)
        ?.output,
      "suites",
    ),
  );

  const retenues = new Set<string>();
  return [...imposees, ...duModele]
    .filter(({ label }) => {
      const cle = normaliser(label);
      if (retenues.has(cle)) return false;
      retenues.add(cle);
      return true;
    })
    .slice(0, NOMBRE_MAX_SUITES);
}
