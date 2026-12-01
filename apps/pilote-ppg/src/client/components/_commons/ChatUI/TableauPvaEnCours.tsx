import { telechargerCsv } from "@/client/utils/csv";
import { horodatage } from "@/client/utils/date/date";
import { pluriel } from "@/client/utils/strings";
import { csvPvaEnCours } from "@/components/_commons/ChatUI/csvPvaEnCours";
import { DetailLignePva } from "@/components/_commons/ChatUI/DetailLignePva";
import { libelleGroupePva } from "@/components/_commons/ChatUI/detailPvaEnCours";
import { LigneGroupeIndicateursACompleter } from "@/components/_commons/ChatUI/LigneGroupeIndicateursACompleter";
import { SelecteurRegroupement } from "@/components/_commons/ChatUI/TableauIndicateursACompleter";
import { useTableauPvaEnCours } from "@/components/_commons/ChatUI/useTableauPvaEnCours";
import { Icone } from "@/components/_commons/Icone";
import { DownloadIcon } from "@/components/_commons/Icones/DownloadIcon";
import { Button } from "@/components/shared/Button";
import type { DetailPvaEnCours } from "@/server/albert/tools/sortiePvaEnCours";
import { clsxm } from "@/utils/clsxm";

const CELLULE = "px-2 py-1.5 md:px-2 md:py-1.5 align-top text-[13px]/5";
// Les lignes de détail s'alignent sur le libellé du groupe.
const RETRAIT_DETAIL_PAR_NIVEAUX = ["", "[&>td:first-child]:pl-8"];
const RETRAIT_EN_TETE_PAR_NIVEAUX = ["", "[&_th:first-child]:pl-8"];

/**
 * Les PVA en cours ligne à ligne, au-delà de ce que le modèle relit : replié
 * sous la réponse, filtrable, regroupable, chaque ligne dépliable sur son
 * motif, sa source et son auteur, exportable en CSV.
 */
export const TableauPvaEnCours = ({ detail }: { detail: DetailPvaEnCours }) => {
  const {
    table,
    regroupement,
    regroupements,
    setRegroupement,
    niveauxRegroupement,
    avecChantierDansGroupe,
  } = useTableauPvaEnCours(detail);
  const lignesFiltrees = table
    .getFilteredRowModel()
    .rows.map((row) => row.original);
  const nombreChantiers = new Set(
    lignesFiltrees.map((ligne) => ligne.chantier_id),
  ).size;

  return (
    // Déborde de la colonne de texte comme l'encart de synthèse, quand le fil est assez large.
    <div className="border border-dsfr-grey-925 bg-white @5xl:-mx-16">
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <p className="mb-0 text-sm font-bold text-dsfr-grey-50">
          Propositions de valeur d'avancement en cours · {detail.perimetre} ·{" "}
          {pluriel(lignesFiltrees.length, "proposition", "propositions")} ·{" "}
          {pluriel(nombreChantiers, "chantier", "chantiers")}
        </p>
        <Button
          iconLeft={
            <Icone className="h-4 w-4 text-current" icone={DownloadIcon} />
          }
          onClick={() => {
            telechargerCsv(
              csvPvaEnCours({ lignes: lignesFiltrees }),
              `pva-en-cours-${horodatage()}`,
            );
          }}
          size="sm"
          variant="secondary"
        >
          Exporter
        </Button>
      </div>
      <details>
        <summary className="cursor-pointer border-t border-dsfr-grey-925 px-4 py-2 text-sm text-dsfr-grey-50">
          Afficher le détail
        </summary>
        <table.Filters
          className="border-t border-dsfr-grey-925"
          layout="compact"
          searchPlaceholder="Rechercher un territoire, un indicateur…"
        >
          <SelecteurRegroupement
            onChange={setRegroupement}
            regroupement={regroupement}
            regroupements={regroupements}
          />
        </table.Filters>
        <table.Root
          caption="Détail des propositions de valeur d'avancement en cours"
          captionHidden
          className="table-fixed"
          containerClassName="max-h-[28rem] overflow-y-auto"
          empty={{ title: "Aucune ligne ne correspond à ces filtres." }}
        >
          <table.Header
            cellClassName="px-2 py-1.5 pb-1.5 md:px-2 md:py-1.5 md:pb-1.5 text-xs/4 align-bottom"
            className={clsxm(
              "sticky top-0 z-10",
              RETRAIT_EN_TETE_PAR_NIVEAUX[niveauxRegroupement],
            )}
          />
          <table.Body
            cellClassName={clsxm(CELLULE, "border-t border-dsfr-grey-950")}
            className="[&>tr:nth-child(even)]:[--table-row-bg:theme(colors.white)]"
            renderGroupRow={(row) => (
              <LigneGroupeIndicateursACompleter
                className={CELLULE}
                deplie={row.getIsExpanded()}
                nombreColonnes={table.getVisibleLeafColumns().length}
                onBasculer={row.getToggleExpandedHandler()}
                premierNiveau={false}
                profondeur={row.depth}
                {...libelleGroupePva({
                  colonne: row.groupingColumnId ?? "",
                  lignes: row.getLeafRows().map((feuille) => feuille.original),
                  avecChantier: avecChantierDansGroupe,
                })}
              />
            )}
            renderRowDetail={(row) => <DetailLignePva ligne={row.original} />}
            rowClassName={RETRAIT_DETAIL_PAR_NIVEAUX[niveauxRegroupement]}
          />
        </table.Root>
      </details>
    </div>
  );
};
