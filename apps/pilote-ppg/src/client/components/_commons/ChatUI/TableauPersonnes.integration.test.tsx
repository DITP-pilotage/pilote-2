import { render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { TableauPersonnes } from "@/components/_commons/ChatUI/TableauPersonnes";
import type { GetPersonnesOutput } from "@/server/albert/tools/sortiePersonnes";
import { personReference } from "@/shared/personne/personReference";

const JEANNE_ID = "0b3c1f2e-8a4d-4c6b-9e1f-2a3b4c5d6e7f";
const PAUL_ID = "1c4d2f3e-9b5e-4d7c-8f2a-3b4c5d6e7f80";
const NOMS: Record<string, string> = {
  [JEANNE_ID]: "Jeanne Martin",
  [PAUL_ID]: "Paul Durand",
};

// Le nom vient d'un appel au serveur : seul le rendu du tableau est vérifié ici.
vi.mock("@/components/_commons/ChatUI/persons/PersonMention", () => ({
  PersonMention: ({ id }: { id: string }) => <span>{NOMS[id]}</span>,
}));

const URGENCES = { id: "CH-005", nom: "Désengorger les urgences" };
const FIBRE = { id: "CH-019", nom: "Déployer le très haut débit" };

const sortie = (
  surcharge: Partial<GetPersonnesOutput>,
): GetPersonnesOutput => ({
  lignes: [],
  tableau: true,
  totaux: [],
  sans_personne: [],
  ...surcharge,
});

describe("TableauPersonnes", () => {
  test("liste les responsables locaux d'un chantier par territoire, le chantier dans le titre, et ce qui n'en a pas", () => {
    // When
    render(
      <TableauPersonnes
        output={sortie({
          lignes: [
            {
              role: "responsables_locaux",
              chantier: URGENCES,
              territoire: { code: "REG-53", nom: "Bretagne", maille: "REG" },
              personnes: [personReference(JEANNE_ID), personReference(PAUL_ID)],
            },
          ],
          totaux: [
            {
              role: "responsables_locaux",
              personnes: 2,
              chantiers: 1,
              territoires: 1,
            },
          ],
          sans_personne: [
            {
              role: "responsables_locaux",
              chantier: URGENCES,
              territoire: { code: "DEPT-29", nom: "Finistère", maille: "DEPT" },
            },
          ],
        })}
      />,
    );

    // Then
    expect(
      screen.getByText(
        "Responsables locaux · CH-005 — Désengorger les urgences · 2 personnes · 1 territoire",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sans responsable local renseigné : Finistère."),
    ).toBeInTheDocument();
    const tableau = screen.getByRole("table", { name: "Responsables locaux" });
    expect(
      within(tableau)
        .getAllByRole("columnheader")
        .map((cellule) => cellule.textContent),
    ).toEqual(["Territoire", "Responsables locaux"]);
    expect(
      within(tableau)
        .getAllByRole("cell")
        .map((cellule) => cellule.textContent),
    ).toEqual(["Bretagne", "Jeanne MartinPaul Durand"]);
  });

  test("garde la colonne du chantier quand les lignes en couvrent plusieurs", () => {
    // When
    render(
      <TableauPersonnes
        output={sortie({
          lignes: [URGENCES, FIBRE].map((chantier) => ({
            role: "responsables_locaux" as const,
            chantier,
            territoire: { code: "REG-53", nom: "Bretagne", maille: "REG" },
            personnes: [personReference(JEANNE_ID)],
          })),
        })}
      />,
    );

    // Then
    expect(
      screen.getAllByRole("columnheader").map((cellule) => cellule.textContent),
    ).toEqual(["Territoire", "Chantier", "Responsables locaux"]);
  });

  test("affiche une section par rôle, les directeurs de projet par chantier", () => {
    // When
    render(
      <TableauPersonnes
        output={sortie({
          lignes: [
            {
              role: "directeurs_projet",
              chantier: URGENCES,
              personnes: [personReference(JEANNE_ID)],
            },
            {
              role: "coordinateurs_territoriaux",
              territoire: { code: "REG-53", nom: "Bretagne", maille: "REG" },
              personnes: [personReference(PAUL_ID)],
            },
          ],
        })}
      />,
    );

    // Then
    expect(
      within(screen.getByRole("table", { name: "Directeurs de projet" }))
        .getAllByRole("cell")
        .map((cellule) => cellule.textContent),
    ).toEqual(["CH-005 — Désengorger les urgences", "Jeanne Martin"]);
    expect(
      within(screen.getByRole("table", { name: "Coordinateurs territoriaux" }))
        .getAllByRole("cell")
        .map((cellule) => cellule.textContent),
    ).toEqual(["Bretagne", "Paul Durand"]);
  });

  test("dit qu'un tableau coupé n'est pas complet", () => {
    // When
    render(
      <TableauPersonnes
        output={sortie({
          lignes: [
            {
              role: "directeurs_projet",
              chantier: URGENCES,
              personnes: [personReference(JEANNE_ID)],
            },
          ],
          lignes_total: 1200,
        })}
      />,
    );

    // Then
    expect(
      screen.getByText(/Le tableau affiche les 1 premières lignes sur 1.200/),
    ).toBeInTheDocument();
  });
});
