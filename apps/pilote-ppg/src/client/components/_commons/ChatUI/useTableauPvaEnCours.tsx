import {
  columnFilteringFeature,
  columnGroupingFeature,
  createExpandedRowModel,
  createFilteredRowModel,
  createGroupedRowModel,
  globalFilteringFeature,
  rowExpandingFeature,
  tableFeatures,
} from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { filtreTerritoires } from "@/client/utils/territoire/filtreTerritoires";
import { CellulePvaEnCours } from "@/components/_commons/ChatUI/CellulePvaEnCours";
import {
  LIBELLES_ETAT,
  libelleChantier,
  libelleIndicateur,
  libelleTerritoire,
} from "@/components/_commons/ChatUI/detailPvaEnCours";
import { IconeDepliage } from "@/components/_commons/ChatUI/IconeDepliage";
import { createDataTableHook } from "@/components/shared/DataTable/createDataTableHook";
import { filterFnOneOf } from "@/components/shared/DataTable/filterFns";
import type {
  FilterDescriptor,
  FilterOption,
} from "@/components/shared/DataTable/types";
import type {
  DetailPvaEnCours,
  LignePvaDetail,
} from "@/server/albert/tools/sortiePvaEnCours";
import { clsxm } from "@/utils/clsxm";

const tableauPvaEnCours = createDataTableHook(
  tableFeatures({
    columnFilteringFeature,
    globalFilteringFeature,
    columnGroupingFeature,
    rowExpandingFeature,
    filteredRowModel: createFilteredRowModel(),
    groupedRowModel: createGroupedRowModel(),
    expandedRowModel: createExpandedRowModel(),
  }),
);

const REGROUPEMENTS = [
  { value: "chantier", label: "Chantier" },
  { value: "indicateur", label: "Indicateur" },
  { value: "territoire", label: "Territoire" },
  { value: "aucun", label: "Aucun" },
] as const;

export type RegroupementPva = (typeof REGROUPEMENTS)[number]["value"];

const COLONNES_REGROUPEES: Record<RegroupementPva, string[]> = {
  chantier: ["chantier"],
  indicateur: ["indicateur"],
  territoire: ["territoire"],
  aucun: [],
};

export type ColonneTableauPva =
  "chantier" | "indicateur" | "territoire" | "valeurs" | "proposee_le" | "etat";

const COLONNES: { id: ColonneTableauPva; titre: string }[] = [
  { id: "chantier", titre: "Chantier" },
  { id: "indicateur", titre: "Indicateur" },
  { id: "territoire", titre: "Territoire" },
  { id: "valeurs", titre: "Valeur d'avancement → proposée" },
  { id: "proposee_le", titre: "Proposée le" },
  { id: "etat", titre: "État" },
];

const ACCESSEURS: Record<ColonneTableauPva, (ligne: LignePvaDetail) => string> =
  {
    chantier: (ligne) => ligne.chantier_id,
    indicateur: (ligne) => ligne.indicateur_id,
    territoire: (ligne) => ligne.territoire_code,
    valeurs: (ligne) => String(ligne.valeur_proposee),
    proposee_le: (ligne) => ligne.date_proposition,
    etat: (ligne) => ligne.etat,
  };

// Tableau en largeur fixe : l'indicateur prend le reste.
const LARGEURS: Partial<Record<ColonneTableauPva, string>> = {
  territoire: "7rem",
  valeurs: "8.5rem",
  proposee_le: "6rem",
  etat: "7.5rem",
};

const champsRecherche = (ligne: LignePvaDetail) => [
  ligne.chantier_id,
  ligne.chantier_nom,
  ligne.indicateur_id,
  ligne.indicateur_nom,
  ligne.territoire_code,
  ligne.territoire_nom_affiche,
];

const optionsDistinctes = (valeurs: FilterOption[]) => [
  ...new Map(valeurs.map((option) => [option.value, option])).values(),
];

const filtre = (
  label: string,
  {
    options,
    groups,
  }: {
    options: FilterOption[];
    groups?: { label: string; values: string[] }[];
  },
): FilterDescriptor | undefined =>
  options.length > 1
    ? { type: "multiselect", label, options, ...(groups && { groups }) }
    : undefined;

const columnHelper = tableauPvaEnCours.createColumnHelper<LignePvaDetail>();

const useColonnes = (lignes: LignePvaDetail[], avecChantier: boolean) =>
  useMemo(() => {
    const filtres: Partial<Record<ColonneTableauPva, FilterDescriptor>> = {
      chantier: filtre("Chantier", {
        options: optionsDistinctes(
          lignes.map((ligne) => ({
            value: ligne.chantier_id,
            label: libelleChantier(ligne),
          })),
        ),
      }),
      territoire: filtre(
        "Territoire",
        filtreTerritoires(
          lignes.map((ligne) => ({
            code: ligne.territoire_code,
            libelle: libelleTerritoire(ligne),
            maille: ligne.maille,
          })),
        ),
      ),
      etat: filtre("État", {
        options: optionsDistinctes(
          lignes.map((ligne) => ({
            value: ligne.etat,
            label: LIBELLES_ETAT[ligne.etat],
          })),
        ),
      }),
    };
    return columnHelper.columns([
      columnHelper.display({
        id: "deplier",
        header: () => <span className="sr-only">Détail</span>,
        cell: ({ row }) => (
          <button
            aria-expanded={row.getIsExpanded()}
            aria-label={`Détail de ${libelleIndicateur(row.original)} · ${libelleTerritoire(row.original)}`}
            className={clsxm(
              "flex h-6 w-6 items-center justify-center p-0",
              row.getIsExpanded()
                ? "text-dsfr-blue-france-sun-113"
                : "text-dsfr-mention-grey",
            )}
            onClick={row.getToggleExpandedHandler()}
            type="button"
          >
            <IconeDepliage deplie={row.getIsExpanded()} />
          </button>
        ),
        meta: { label: "Détail", width: "2rem" },
      }),
      ...COLONNES.map((colonne) =>
        columnHelper.accessor(ACCESSEURS[colonne.id], {
          id: colonne.id,
          header: colonne.titre,
          cell: ({ row }) => (
            <CellulePvaEnCours
              avecChantier={avecChantier}
              colonne={colonne.id}
              ligne={row.original}
            />
          ),
          filterFn: filterFnOneOf,
          meta: {
            filter: filtres[colonne.id],
            width: LARGEURS[colonne.id],
          },
        }),
      ),
    ]);
  }, [lignes, avecChantier]);

export const useTableauPvaEnCours = (detail: DetailPvaEnCours) => {
  const lignes = detail.lignes;
  const chantierIds = useMemo(
    () => [...new Set(lignes.map((ligne) => ligne.chantier_id))],
    [lignes],
  );
  const plusieursChantiers = chantierIds.length > 1;
  const [regroupement, setRegroupement] = useState<RegroupementPva>("chantier");
  const colonnesRegroupees = COLONNES_REGROUPEES[regroupement];

  const table = tableauPvaEnCours.useDataTable({
    data: lignes,
    columns: useColonnes(lignes, regroupement !== "chantier"),
    search: champsRecherche,
    getRowId: (ligne) =>
      `${ligne.indicateur_id}|${ligne.territoire_code}|${ligne.date_valeur_proposee}`,
    getRowCanExpand: () => true,
    // Les colonnes regroupées sont masquées : l'ordre des colonnes et des filtres ne bouge pas.
    groupedColumnMode: false,
    initialState: {
      expanded: Object.fromEntries(
        chantierIds.map((chantierId) => [`chantier:${chantierId}`, true]),
      ),
    },
    state: {
      grouping: colonnesRegroupees,
      columnVisibility: Object.fromEntries([
        ["chantier", false],
        ...colonnesRegroupees.map((colonne) => [colonne, false]),
      ]),
    },
  });

  return {
    table,
    regroupement,
    regroupements: REGROUPEMENTS,
    setRegroupement,
    niveauxRegroupement: colonnesRegroupees.length,
    avecChantierDansGroupe: regroupement === "indicateur" && plusieursChantiers,
  };
};
