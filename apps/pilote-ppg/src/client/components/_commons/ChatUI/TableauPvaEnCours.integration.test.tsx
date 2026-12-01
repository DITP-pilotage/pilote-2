import { fireEvent, screen, within } from "@testing-library/react";
import { render } from "@/components/shared/DataTable/testUtils";
import "@testing-library/jest-dom";
import { TableauPvaEnCours } from "@/components/_commons/ChatUI/TableauPvaEnCours";
import type {
  DetailPvaEnCours,
  LignePvaDetail,
} from "@/server/albert/tools/sortiePvaEnCours";

const assistant = vi.hoisted(() => ({
  push: vi.fn(),
  passerEnFenetre: vi.fn(),
  minimize: vi.fn(),
}));

vi.mock("next/router", () => ({
  useRouter: () => ({ push: assistant.push }),
}));

vi.mock(
  "@/components/_commons/ChatUI/AlbertConversationProvider",
  async (importOriginal) => ({
    ...(await importOriginal()),
    useAlbertConversation: () => ({
      display: "modal",
      vuesDisponibles: ["floating", "sidePanel", "modal"],
      passerEnFenetre: assistant.passerEnFenetre,
      minimize: assistant.minimize,
    }),
  }),
);

const ligne = (
  surcharge: Partial<LignePvaDetail> &
    Pick<LignePvaDetail, "indicateur_id" | "territoire_code">,
): LignePvaDetail => ({
  chantier_id: "CH-012",
  chantier_nom: "France Services",
  indicateur_nom: `Nom ${surcharge.indicateur_id}`,
  unite: "Nombre",
  maille: "DEPT",
  territoire_nom_affiche: `${surcharge.territoire_code.slice(5)} - Territoire`,
  valeur_avancement: 41,
  date_valeur_avancement: "2025-12-01",
  valeur_proposee: 44,
  date_valeur_proposee: "2026-03-01",
  date_proposition: "2026-04-02",
  etat: "EN_ATTENTE",
  date_reception_accusee: null,
  motif: "Trois structures oubliées",
  source_donnee_et_methode_calcul: "Liste préfectorale",
  auteur: "Marie Dupont",
  ...surcharge,
});

const DETAIL: DetailPvaEnCours = {
  perimetre: "Bretagne et ses départements",
  lignes: [
    ligne({
      indicateur_id: "IND-245",
      territoire_code: "DEPT-29",
      territoire_nom_affiche: "29 - Finistère",
    }),
    ligne({
      indicateur_id: "IND-246",
      territoire_code: "DEPT-35",
      territoire_nom_affiche: "35 - Ille-et-Vilaine",
      etat: "RECEPTION_ACCUSEE",
      date_reception_accusee: "2026-04-10",
      valeur_avancement: null,
      date_valeur_avancement: null,
      motif: null,
    }),
  ],
};

const afficher = (detail: DetailPvaEnCours) => {
  render(<TableauPvaEnCours detail={detail} />);
};

describe("TableauPvaEnCours", () => {
  test("affiche l'en-tête avec le périmètre et les nombres", () => {
    // When
    render(<TableauPvaEnCours detail={DETAIL} />);

    // Then
    expect(
      screen.getByText(
        "Propositions de valeur d'avancement en cours · Bretagne et ses départements · 2 propositions · 1 chantier",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", {
        name: "Valeur d'avancement → proposée",
      }),
    ).toBeInTheDocument();
  });

  test("affiche le tableau sans repli", () => {
    // When
    afficher(DETAIL);

    // Then
    expect(screen.getByRole("table").closest("details")).toBeNull();
  });

  test("déplie une ligne avec motif, source, auteur et lien vers la page chantier", () => {
    // Given
    afficher(DETAIL);

    // When
    fireEvent.click(
      screen.getByRole("button", { name: /IND-245 Nom IND-245/ }),
    );

    // Then
    expect(screen.getByText("Trois structures oubliées")).toBeInTheDocument();
    expect(screen.getByText("Liste préfectorale")).toBeInTheDocument();
    expect(screen.getByText("Proposée par Marie Dupont")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Voir l'indicateur sur la page chantier : IND-245 Nom IND-245 · 29 - Finistère",
      }),
    ).toHaveAttribute("href", "/chantier/CH-012/DEPT-29");
    expect(
      screen.getByText("Voir l'indicateur sur la page chantier"),
    ).toBeInTheDocument();
  });

  test("met l'unité et les mois sous les valeurs, et ne les répète pas dans le détail", () => {
    // Given
    afficher(DETAIL);
    const bouton = screen.getByRole("button", { name: /IND-245 Nom IND-245/ });

    // When
    fireEvent.click(bouton);

    // Then
    const ligneOuverte = bouton.closest("tr") as HTMLElement;
    expect(
      within(ligneOuverte).getByText("Nombre · 12/2025 → 03/2026"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Unité")).not.toBeInTheDocument();
  });

  test("donne la date de proposition sur la ligne, sans la répéter dans le détail", () => {
    // Given
    afficher(DETAIL);
    const bouton = screen.getByRole("button", { name: /IND-245 Nom IND-245/ });

    // When
    fireEvent.click(bouton);

    // Then
    const ligneOuverte = bouton.closest("tr") as HTMLElement;
    expect(within(ligneOuverte).getByText("02/04/2026")).toBeInTheDocument();
    expect(screen.getByText("Proposée par Marie Dupont")).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "Proposée le" }),
    ).toBeInTheDocument();
  });

  test("ajoute l'accusé de réception au pied du détail", () => {
    // Given
    afficher(DETAIL);

    // When
    fireEvent.click(
      screen.getByRole("button", { name: /IND-246 Nom IND-246/ }),
    );

    // Then
    expect(
      screen.getByText(
        "Proposée par Marie Dupont · réception accusée le 10/04/2026",
      ),
    ).toBeInTheDocument();
  });

  test("signale un auteur non renseigné", () => {
    // Given
    afficher({
      perimetre: "Finistère",
      lignes: [
        ligne({
          indicateur_id: "IND-245",
          territoire_code: "DEPT-29",
          auteur: null,
        }),
      ],
    });

    // When
    fireEvent.click(
      screen.getByRole("button", { name: /IND-245 Nom IND-245/ }),
    );

    // Then
    expect(screen.getByText("Auteur non renseigné")).toBeInTheDocument();
  });

  test("n'écrit le code du chantier sur les lignes que hors regroupement par chantier", () => {
    // Given
    afficher(DETAIL);
    const ligneRegroupeeParChantier = screen
      .getByRole("button", { name: /IND-245 Nom IND-245/ })
      .closest("tr") as HTMLElement;
    expect(
      within(ligneRegroupeeParChantier).queryByText(/CH-012/),
    ).not.toBeInTheDocument();

    // When
    fireEvent.change(screen.getByLabelText("Regrouper par"), {
      target: { value: "aucun" },
    });

    // Then
    const ligneSansRegroupement = screen
      .getByRole("button", { name: /IND-245 Nom IND-245/ })
      .closest("tr") as HTMLElement;
    expect(
      within(ligneSansRegroupement).getByText("CH-012 · IND-245"),
    ).toBeInTheDocument();
  });

  test("affiche Non renseignée sans valeur d'avancement et Non renseigné sans motif", () => {
    // Given
    afficher(DETAIL);

    // When
    fireEvent.click(
      screen.getByRole("button", { name: /IND-246 Nom IND-246/ }),
    );

    // Then
    const ligneAccusee = screen
      .getByRole("button", { name: /IND-246 Nom IND-246/ })
      .closest("tr") as HTMLElement;
    expect(
      within(ligneAccusee).getByText("Non renseignée"),
    ).toBeInTheDocument();
    expect(screen.getByText("Non renseigné")).toBeInTheDocument();
  });

  test("distingue les états par leur badge", () => {
    // When
    afficher(DETAIL);

    // Then
    expect(screen.getByText("En attente")).toBeInTheDocument();
    expect(screen.getByText("Réception accusée")).toBeInTheDocument();
  });

  test("regroupe par territoire", () => {
    // Given
    afficher(DETAIL);

    // When
    fireEvent.change(screen.getByLabelText("Regrouper par"), {
      target: { value: "territoire" },
    });

    // Then
    expect(
      screen.getByRole("button", { name: "29 - Finistère · 1 proposition" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "35 - Ille-et-Vilaine · 1 proposition",
      }),
    ).toBeInTheDocument();
  });

  test("déplie une ligne regroupée par indicateur", () => {
    // Given
    afficher(DETAIL);
    fireEvent.change(screen.getByLabelText("Regrouper par"), {
      target: { value: "indicateur" },
    });
    fireEvent.click(
      screen.getByRole("button", {
        name: "IND-245 Nom IND-245 · 1 proposition",
      }),
    );

    // When
    fireEvent.click(
      screen.getByRole("button", {
        name: "Détail de IND-245 Nom IND-245 · 29 - Finistère",
      }),
    );

    // Then
    expect(screen.getByText("Trois structures oubliées")).toBeInTheDocument();
  });

  test("place le lien vers la page chantier hors de la liste des informations", () => {
    // Given
    afficher(DETAIL);

    // When
    fireEvent.click(
      screen.getByRole("button", { name: /IND-245 Nom IND-245/ }),
    );

    // Then
    expect(
      screen
        .getByRole("link", {
          name: "Voir l'indicateur sur la page chantier : IND-245 Nom IND-245 · 29 - Finistère",
        })
        .closest("dl"),
    ).toBeNull();
  });

  test("passe l'assistant du plein écran à la fenêtre flottante et ouvre la page chantier", () => {
    // Given
    afficher(DETAIL);
    fireEvent.click(
      screen.getByRole("button", { name: /IND-245 Nom IND-245/ }),
    );

    // When
    fireEvent.click(
      screen.getByRole("link", {
        name: "Voir l'indicateur sur la page chantier : IND-245 Nom IND-245 · 29 - Finistère",
      }),
    );

    // Then
    expect(assistant.passerEnFenetre).toHaveBeenCalledOnce();
    expect(assistant.push).toHaveBeenCalledWith("/chantier/CH-012/DEPT-29");
  });
});
