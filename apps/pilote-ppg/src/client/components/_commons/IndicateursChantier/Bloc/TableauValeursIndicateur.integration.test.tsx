import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { TableauValeursIndicateur } from "@/components/_commons/IndicateursChantier/Bloc/TableauValeursIndicateur";
import { DétailsIndicateur } from "@/shared/indicateur/DetailsIndicateur.interface";

const créerDétailsIndicateur = (
  surcharge: Partial<DétailsIndicateur>,
): DétailsIndicateur => ({
  codeInsee: "29",
  valeurInitiale: 10,
  dateValeurInitiale: "2020-06-15",
  historiquesValeurs: [],
  valeurAvancement: 42,
  dateValeurAvancement: "2025-06-15",
  valeurCibleAnnuelle: 60,
  dateValeurCibleAnnuelle: "2025-12-15",
  // Dernière valeur d'avancement différente de celle du jalon : elle ne doit pas apparaître
  derniereValeurAvancement: 50,
  dateDerniereValeurAvancement: "2026-03-15",
  valeurCible: 90,
  dateValeurCible: "2026-12-15",
  avancement: { annuel: 64, global: 88 },
  proposition: null,
  propositionStatutTerritoire: null,
  propositionStatutDirectionProjet: null,
  unite: null,
  estApplicable: true,
  dateImport: null,
  ponderation: null,
  prochaineDateValeurAvancement: null,
  prochaineDateMaj: null,
  prochaineDateMajJours: null,
  estAJour: null,
  tendance: null,
  listeValeursCiblesAnnuelles: [],
  ...surcharge,
});

const lireLignes = () =>
  screen
    .getAllByRole("row")
    .map((ligne) =>
      Array.from((ligne as HTMLTableRowElement).cells).map(
        (cellule) => cellule.textContent,
      ),
    );

describe("TableauValeursIndicateur", () => {
  test("affiche les valeurs du jalon sous des libellés portant le jalon, sans le mandat", () => {
    // Given
    const données = créerDétailsIndicateur({});

    // When
    render(
      <TableauValeursIndicateur
        données={données}
        jalon={2025}
        territoireNom="Finistère"
      />,
    );

    // Then
    expect(lireLignes()).toEqual([
      ["Territoire", "Finistère"],
      ["Valeur initiale", "10(06/2020)"],
      ["Valeur d'avancement", "42(06/2025)"],
      ["Cible 2025", "60(12/2025)"],
      ["Avancement 2025", "64 %"],
    ]);
  });

  test("n'affiche pas de date de cible quand la cible du jalon n'en a pas", () => {
    // Given
    const données = créerDétailsIndicateur({ dateValeurCibleAnnuelle: null });

    // When
    render(
      <TableauValeursIndicateur
        données={données}
        jalon={2025}
        territoireNom="Finistère"
      />,
    );

    // Then
    expect(lireLignes()).toContainEqual(["Cible 2025", "60"]);
  });
});
