import { describe, expect, test } from "vitest";
import { mock } from "vitest-mock-extended";
import {
  CONSIGNE_SUITE_PVA,
  createGetChantiersSignalesTool,
  type GetChantiersSignalesOutput,
} from "@/server/albert/tools/getChantiersSignales";
import type { GetChantiersSignalesDetailQuery } from "@/server/chantiers/infrastructure/queries/GetChantiersSignalesDetailQuery";
import type { TypeAlerteChantier } from "@/server/chantiers/app/contrats/TypeAlerteChantier";

const buildTool = ({
  queryResult,
  territoiresAccessibles,
  chantiersAccessibles,
}: {
  queryResult: Awaited<ReturnType<GetChantiersSignalesDetailQuery["execute"]>>;
  territoiresAccessibles: string[];
  chantiersAccessibles: string[];
}) => {
  const query = mock<GetChantiersSignalesDetailQuery>({
    execute: async () => queryResult,
  });
  return createGetChantiersSignalesTool({
    getChantiersSignalesDetailQuery: query,
  })({ territoiresAccessibles, chantiersAccessibles });
};

const executeTool = async (
  tool: ReturnType<ReturnType<typeof createGetChantiersSignalesTool>>,
  input: {
    territoire_code: string;
    categories?: TypeAlerteChantier[];
    chantier_ids?: string[];
  },
): Promise<GetChantiersSignalesOutput> =>
  tool.execute!(input, {
    toolCallId: "test",
    messages: [],
    abortSignal: undefined,
    context: {},
  }) as Promise<GetChantiersSignalesOutput>;

describe("createGetChantiersSignalesTool description", () => {
  test("oriente une synthèse non renseignée vers les chantiers signalés", () => {
    // When
    const tool = buildTool({
      queryResult: [],
      territoiresAccessibles: [],
      chantiersAccessibles: [],
    });

    // Then
    expect(tool.description).toContain("« sans synthèse renseignée »");
  });
});

describe("createGetChantiersSignalesTool execute", () => {
  test("refuse l'accès à un territoire non accessible sans appeler la query", async () => {
    // Given
    const tool = buildTool({
      queryResult: [],
      territoiresAccessibles: ["NAT-FR"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, {
      territoire_code: "REG-11",
    });

    // Then
    expect(result).toEqual({
      resultats: [],
      categories_non_applicables: [],
      acces_refuse: true,
    });
  });

  test("signale un accès refusé quand aucun chantier_ids demandé n'est accessible", async () => {
    // Given
    const tool = buildTool({
      queryResult: [],
      territoiresAccessibles: ["NAT-FR"],
      chantiersAccessibles: ["CH-002"],
    });

    // When
    const result = await executeTool(tool, {
      territoire_code: "NAT-FR",
      chantier_ids: ["CH-001"],
    });

    // Then
    expect(result).toEqual({
      resultats: [],
      categories_non_applicables: [],
      acces_refuse: true,
    });
  });

  test("sépare les catégories applicables et non applicables au national", async () => {
    // Given — ecart/baisse ne sont pas applicables au national
    const tool = buildTool({
      queryResult: [
        {
          id: "CH-001",
          nom: "CH-001 — Chantier test",
          meteo: "NON_RENSEIGNEE",
          ecart: null,
          typesAlerte: ["estEnAlerteMétéoNonRenseignée"],
        },
      ],
      territoiresAccessibles: ["NAT-FR"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, {
      territoire_code: "NAT-FR",
      categories: ["estEnAlerteÉcart", "estEnAlerteMétéoNonRenseignée"],
    });

    // Then
    expect(result).toEqual({
      resultats: [
        {
          id: "CH-001",
          nom: "CH-001 — Chantier test",
          ecart: null,
          niveau_de_confiance: "Non renseignée",
          categories: ["Météo et synthèse non renseignées"],
        },
      ],
      categories_non_applicables: ["Retard par rapport à la médiane"],
    });
  });

  test("sépare les catégories applicables et non applicables au régional", async () => {
    // Given — taux_non_calcule n'est pas applicable au régional
    const tool = buildTool({
      queryResult: [],
      territoiresAccessibles: ["REG-11"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, {
      territoire_code: "REG-11",
      categories: ["estEnAlerteTauxAvancementNonCalculé", "estEnAlerteÉcart"],
    });

    // Then
    expect(result).toEqual({
      resultats: [],
      categories_non_applicables: ["Taux d'avancement non calculé"],
    });
  });

  test("sépare les catégories applicables et non applicables au départemental", async () => {
    // Given — absence_taux_departemental n'est pas applicable au départemental
    const tool = buildTool({
      queryResult: [],
      territoiresAccessibles: ["DEPT-75"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, {
      territoire_code: "DEPT-75",
      categories: [
        "estEnAlerteAbscenceTauxAvancementDepartemental",
        "estEnAlerteBaisse",
      ],
    });

    // Then
    expect(result).toEqual({
      resultats: [],
      categories_non_applicables: [
        "Absence de taux d'avancement départemental",
      ],
    });
  });

  test("interroge toutes les catégories applicables à la maille quand categories est absent", async () => {
    // Given
    const tool = buildTool({
      queryResult: [],
      territoiresAccessibles: ["NAT-FR"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, {
      territoire_code: "NAT-FR",
    });

    // Then — pas de categories_non_applicables, toutes les catégories nationales ont été interrogées
    expect(result).toEqual({
      resultats: [],
      categories_non_applicables: [],
    });
  });

  test("demande de proposer le détail des PVA quand un chantier ressort pour une PVA", async () => {
    // Given
    const tool = buildTool({
      queryResult: [
        {
          id: "CH-001",
          nom: "CH-001 — Chantier test",
          meteo: null,
          ecart: null,
          typesAlerte: ["estEnAlertePossedePropositionsValeurAvancement"],
        },
      ],
      territoiresAccessibles: ["REG-53"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, { territoire_code: "REG-53" });

    // Then
    expect(result).toEqual({
      resultats: [
        {
          id: "CH-001",
          nom: "CH-001 — Chantier test",
          ecart: null,
          niveau_de_confiance: null,
          categories: ["Proposition de valeur d'avancement"],
        },
      ],
      categories_non_applicables: [],
      consigne: CONSIGNE_SUITE_PVA,
    });
  });

  test("ne demande aucune suite quand aucun chantier ne ressort pour une PVA", async () => {
    // Given
    const tool = buildTool({
      queryResult: [
        {
          id: "CH-001",
          nom: "CH-001 — Chantier test",
          meteo: null,
          ecart: null,
          typesAlerte: ["estEnAlerteÉcart"],
        },
      ],
      territoiresAccessibles: ["REG-53"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, { territoire_code: "REG-53" });

    // Then
    expect(result).toEqual({
      resultats: [
        {
          id: "CH-001",
          nom: "CH-001 — Chantier test",
          ecart: null,
          niveau_de_confiance: null,
          categories: ["Retard par rapport à la médiane"],
        },
      ],
      categories_non_applicables: [],
    });
  });
});
