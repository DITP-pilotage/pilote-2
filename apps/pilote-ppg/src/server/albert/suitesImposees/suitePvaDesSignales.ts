import type { RegleSuitesImposees } from "@/server/albert/suitesImposees/suiteImposee";
import type {
  GetChantiersSignalesInput,
  GetChantiersSignalesOutput,
} from "@/server/albert/tools/getChantiersSignales";
import { libelleCategorieSignalement } from "@/server/albert/tools/libelles";
import type {
  GetTerritoiresIdentiteQuery,
  TerritoireIdentiteResult,
} from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";

/** La sortie de l'outil ne porte que les libellés des catégories. */
const LIBELLE_CATEGORIE_PVA = libelleCategorieSignalement({
  categorie: "estEnAlertePossedePropositionsValeurAvancement",
});

/** Le périmètre du signalement, que la suite reprend pour que les nombres portent sur les mêmes territoires. */
function libelleSuitePva({
  territoire,
  chantierIds,
}: {
  territoire: TerritoireIdentiteResult;
  chantierIds: string[];
}): string {
  const perimetre = {
    NAT: "toutes les régions et tous les départements",
    REG: `${territoire.nom} (${territoire.code}) et ses départements`,
    DEPT: `${territoire.nom} (${territoire.code})`,
  }[territoire.maille];
  const chantiers =
    chantierIds.length > 0 ? ` des chantiers ${chantierIds.join(", ")}` : "";
  return `Détaille les PVA en cours par indicateur${chantiers} : ${perimetre}`;
}

/**
 * Après les chantiers signalés, la suite vers le détail des PVA en cours dès
 * qu'un chantier ressort avec cette catégorie (PIL-2031). La requête ne
 * renvoie que les catégories interrogées : c'est le cas seulement si la
 * demande incluait les PVA. Les chantiers ne sont cités que si la demande en
 * ciblait.
 */
export function regleSuitePvaDesSignales({
  getTerritoiresIdentiteQuery,
  chantiersAccessibles,
}: {
  getTerritoiresIdentiteQuery: GetTerritoiresIdentiteQuery;
  chantiersAccessibles: string[];
}): RegleSuitesImposees<GetChantiersSignalesInput, GetChantiersSignalesOutput> {
  return async ({ input, output }) => {
    const avecPva = output.resultats.some(({ categories }) =>
      categories.includes(LIBELLE_CATEGORIE_PVA),
    );
    if (!avecPva) return [];

    const territoire = (await getTerritoiresIdentiteQuery.execute()).find(
      ({ code }) => code === input.territoire_code,
    );
    if (!territoire) return [];

    const chantierIds = (input.chantier_ids ?? []).filter((id) =>
      chantiersAccessibles.includes(id),
    );
    return [
      {
        label: libelleSuitePva({ territoire, chantierIds }),
        sujet: "le détail des PVA en cours",
      },
    ];
  };
}
