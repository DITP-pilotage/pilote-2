import { genererContenuCsv } from "@/client/utils/csv";
import { colonnesPva } from "@/components/_commons/ChatUI/detailPvaEnCours";
import type { LignePvaDetail } from "@/server/albert/tools/sortiePvaEnCours";

export const csvPvaEnCours = ({
  lignes,
}: {
  lignes: LignePvaDetail[];
}): string =>
  genererContenuCsv([
    colonnesPva.map((colonne) => colonne.titre),
    ...lignes.map((ligne) =>
      colonnesPva.map((colonne) => colonne.valeur(ligne)),
    ),
  ]);
