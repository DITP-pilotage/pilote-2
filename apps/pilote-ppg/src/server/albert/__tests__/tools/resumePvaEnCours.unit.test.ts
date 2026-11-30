import { describe, expect, test } from "vitest";
import { resumerPvaEnCours } from "@/server/albert/tools/resumePvaEnCours";
import type { LignePvaEnCours } from "@/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery";

const ligne = (
  surcharge: Partial<LignePvaEnCours> &
    Pick<LignePvaEnCours, "chantierId" | "indicateurId" | "territoireCode">,
): LignePvaEnCours => ({
  chantierNom: `Nom ${surcharge.chantierId}`,
  indicateurNom: `Nom ${surcharge.indicateurId}`,
  unite: "Nombre",
  maille: surcharge.territoireCode.startsWith("REG") ? "REG" : "DEPT",
  territoireNomAffiche: surcharge.territoireCode,
  valeurAvancement: 41,
  dateValeurAvancement: "2025-12-01",
  valeurProposee: 44,
  dateValeurProposee: "2026-03-01",
  dateProposition: "2026-04-02",
  etat: "EN_ATTENTE",
  dateReceptionAccusee: null,
  motif: "Motif",
  sourceDonneeEtMethodeCalcul: "Source",
  auteur: "Marie Dupont",
  ...surcharge,
});

const LIGNES: LignePvaEnCours[] = [
  ligne({
    chantierId: "CH-012",
    indicateurId: "IND-245",
    territoireCode: "DEPT-29",
  }),
  ligne({
    chantierId: "CH-012",
    indicateurId: "IND-245",
    territoireCode: "DEPT-35",
    etat: "RECEPTION_ACCUSEE",
  }),
  ligne({
    chantierId: "CH-047",
    indicateurId: "IND-901",
    territoireCode: "REG-53",
  }),
];

describe("resumerPvaEnCours", () => {
  test("compte les PVA au total, par chantier et dont la réception est accusée", () => {
    // When
    const resume = resumerPvaEnCours({
      lignes: LIGNES,
      mailles: ["REG", "DEPT"],
      perimetre: "tous vos territoires",
      unSeulTerritoire: false,
      demandesExplicites: [],
    });

    // Then
    expect(resume).toEqual({
      perimetre: "tous vos territoires",
      nombre_pva: 3,
      dont_reception_accusee: 1,
      chantiers: [
        {
          chantier: "CH-012 · Nom CH-012",
          nombre_pva: 2,
          indicateurs: [
            {
              indicateur: "IND-245 · Nom IND-245",
              régionale: 0,
              départementale: 2,
            },
          ],
        },
        {
          chantier: "CH-047 · Nom CH-047",
          nombre_pva: 1,
          indicateurs: [
            {
              indicateur: "IND-901 · Nom IND-901",
              régionale: 1,
              départementale: 0,
            },
          ],
        },
      ],
    });
  });

  test("compte des PVA et non des territoires par maille", () => {
    // Given
    const deuxDatesDeValeur = [
      ligne({
        chantierId: "CH-012",
        indicateurId: "IND-245",
        territoireCode: "DEPT-29",
        dateValeurProposee: "2025-12-01",
      }),
      ligne({
        chantierId: "CH-012",
        indicateurId: "IND-245",
        territoireCode: "DEPT-29",
        dateValeurProposee: "2026-03-01",
      }),
    ];

    // When
    const resume = resumerPvaEnCours({
      lignes: deuxDatesDeValeur,
      mailles: ["DEPT"],
      perimetre: "tous vos départements",
      unSeulTerritoire: false,
      demandesExplicites: [],
    });

    // Then
    expect(resume.chantiers).toEqual([
      {
        chantier: "CH-012 · Nom CH-012",
        nombre_pva: 2,
        indicateurs: [
          { indicateur: "IND-245 · Nom IND-245", départementale: 2 },
        ],
      },
    ]);
  });

  test("omet les nombres par maille sur un seul territoire interrogé", () => {
    // When
    const resume = resumerPvaEnCours({
      lignes: [LIGNES[0]!],
      mailles: ["DEPT"],
      perimetre: "Finistère",
      unSeulTerritoire: true,
      demandesExplicites: [],
    });

    // Then
    expect(resume.chantiers).toEqual([
      {
        chantier: "CH-012 · Nom CH-012",
        nombre_pva: 1,
        indicateurs: [{ indicateur: "IND-245 · Nom IND-245" }],
      },
    ]);
  });

  test("signale les chantiers ou indicateurs demandés sans PVA en cours", () => {
    // When
    const resume = resumerPvaEnCours({
      lignes: LIGNES,
      mailles: ["REG", "DEPT"],
      perimetre: "CH-012, CH-018, tous vos territoires",
      unSeulTerritoire: false,
      demandesExplicites: ["CH-012", "CH-018"],
    });

    // Then
    expect(resume.sans_pva_en_cours).toEqual(["CH-018"]);
  });

  test("n'a pas de clé sans_pva_en_cours quand toutes les demandes ont une PVA", () => {
    // When
    const resume = resumerPvaEnCours({
      lignes: LIGNES,
      mailles: ["REG", "DEPT"],
      perimetre: "IND-245, tous vos territoires",
      unSeulTerritoire: false,
      demandesExplicites: ["IND-245"],
    });

    // Then
    expect(resume).not.toHaveProperty("sans_pva_en_cours");
  });
});
