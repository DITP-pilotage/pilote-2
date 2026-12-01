import type { ReglesSuitesImposees } from "@/server/albert/suitesImposees/suiteImposee";
import { regleSuitePvaDesSignales } from "@/server/albert/suitesImposees/suitePvaDesSignales";
import type { GetTerritoiresIdentiteQuery } from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";

/**
 * Les règles des suites imposées, une par outil, que `AssistantIA` applique
 * aux outils de l'agent. Une nouvelle suite imposée s'ajoute ici, sans
 * toucher à son outil.
 */
export function createReglesSuitesImposees({
  getTerritoiresIdentiteQuery,
}: {
  getTerritoiresIdentiteQuery: GetTerritoiresIdentiteQuery;
}) {
  return ({
    chantiersAccessibles,
  }: {
    chantiersAccessibles: string[];
  }): ReglesSuitesImposees => ({
    get_chantiers_signales: regleSuitePvaDesSignales({
      getTerritoiresIdentiteQuery,
      chantiersAccessibles,
    }),
  });
}
