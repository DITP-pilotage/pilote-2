import { describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";
import { regleSuitePvaDesSignales } from "@/server/albert/suitesImposees/suitePvaDesSignales";
import type { GetChantiersSignalesOutput } from "@/server/albert/tools/getChantiersSignales";
import { libelleCategorieSignalement } from "@/server/albert/tools/libelles";
import type { TypeAlerteChantier } from "@/server/chantiers/app/contrats/TypeAlerteChantier";
import type { GetTerritoiresIdentiteQuery } from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";

const SUJET = "le détail des PVA en cours";

const construireRegle = ({
  chantiersAccessibles,
}: {
  chantiersAccessibles: string[];
}) => {
  const getTerritoiresIdentiteQuery = mock<GetTerritoiresIdentiteQuery>();
  getTerritoiresIdentiteQuery.execute.mockResolvedValue([
    { code: "NAT-FR", nom: "France", maille: "NAT", code_parent: null },
    { code: "REG-53", nom: "Bretagne", maille: "REG", code_parent: "NAT-FR" },
    {
      code: "DEPT-29",
      nom: "Finistère",
      maille: "DEPT",
      code_parent: "REG-53",
    },
  ]);
  return regleSuitePvaDesSignales({
    getTerritoiresIdentiteQuery,
    chantiersAccessibles,
  });
};

const signalesPour = (
  categorie: TypeAlerteChantier,
): GetChantiersSignalesOutput => ({
  resultats: [
    {
      id: "CH-012",
      nom: "CH-012 — France Services",
      ecart: null,
      niveau_de_confiance: null,
      categories: [libelleCategorieSignalement({ categorie })],
    },
  ],
  categories_non_applicables: [],
});

const SIGNALES_AVEC_PVA = signalesPour(
  "estEnAlertePossedePropositionsValeurAvancement",
);

describe("regleSuitePvaDesSignales", () => {
  it("propose la suite vers les PVA dès qu'un chantier ressort avec la catégorie PVA", async () => {
    // Given
    const regle = construireRegle({ chantiersAccessibles: ["CH-012"] });

    // When
    const suites = await regle({
      input: { territoire_code: "REG-53" },
      output: SIGNALES_AVEC_PVA,
    });

    // Then
    expect(suites).toEqual([
      {
        label:
          "Détaille les PVA en cours par indicateur : Bretagne (REG-53) et ses départements",
        sujet: SUJET,
      },
    ]);
  });

  it("vise toutes les régions et tous les départements depuis la France", async () => {
    // Given
    const regle = construireRegle({ chantiersAccessibles: ["CH-012"] });

    // When
    const suites = await regle({
      input: { territoire_code: "NAT-FR" },
      output: SIGNALES_AVEC_PVA,
    });

    // Then
    expect(suites).toEqual([
      {
        label:
          "Détaille les PVA en cours par indicateur : toutes les régions et tous les départements",
        sujet: SUJET,
      },
    ]);
  });

  it("vise le seul département depuis un département", async () => {
    // Given
    const regle = construireRegle({ chantiersAccessibles: ["CH-012"] });

    // When
    const suites = await regle({
      input: { territoire_code: "DEPT-29" },
      output: SIGNALES_AVEC_PVA,
    });

    // Then
    expect(suites).toEqual([
      {
        label: "Détaille les PVA en cours par indicateur : Finistère (DEPT-29)",
        sujet: SUJET,
      },
    ]);
  });

  it("cite les chantiers demandés", async () => {
    // Given
    const regle = construireRegle({
      chantiersAccessibles: ["CH-012", "CH-047"],
    });

    // When
    const suites = await regle({
      input: { territoire_code: "REG-53", chantier_ids: ["CH-012", "CH-047"] },
      output: SIGNALES_AVEC_PVA,
    });

    // Then
    expect(suites).toEqual([
      {
        label:
          "Détaille les PVA en cours par indicateur des chantiers CH-012, CH-047 : Bretagne (REG-53) et ses départements",
        sujet: SUJET,
      },
    ]);
  });

  it("ne cite que les chantiers accessibles", async () => {
    // Given
    const regle = construireRegle({ chantiersAccessibles: ["CH-012"] });

    // When
    const suites = await regle({
      input: { territoire_code: "REG-53", chantier_ids: ["CH-012", "CH-999"] },
      output: SIGNALES_AVEC_PVA,
    });

    // Then
    expect(suites).toEqual([
      {
        label:
          "Détaille les PVA en cours par indicateur des chantiers CH-012 : Bretagne (REG-53) et ses départements",
        sujet: SUJET,
      },
    ]);
  });

  it("ne propose rien sans chantier signalé pour une PVA", async () => {
    // Given
    const regle = construireRegle({ chantiersAccessibles: ["CH-012"] });

    // When
    const suites = await regle({
      input: { territoire_code: "REG-53" },
      output: signalesPour("estEnAlerteÉcart"),
    });

    // Then
    expect(suites).toEqual([]);
  });
});
