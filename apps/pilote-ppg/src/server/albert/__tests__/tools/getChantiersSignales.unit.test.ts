import { describe, expect, test } from "vitest";
import { mock } from "vitest-mock-extended";
import {
  createGetChantiersSignalesTool,
  type GetChantiersSignalesOutput,
} from "@/server/albert/tools/getChantiersSignales";
import type { GetChantiersSignalesDetailQuery } from "@/server/chantiers/infrastructure/queries/GetChantiersSignalesDetailQuery";
import type { TypeAlerteChantier } from "@/server/chantiers/app/contrats/TypeAlerteChantier";
import type { GetTerritoiresIdentiteQuery } from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";
import type { ModelMessage } from "ai";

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
  return createGetChantiersSignalesTool({
    getChantiersSignalesDetailQuery: query,
    getTerritoiresIdentiteQuery,
  })({ territoiresAccessibles, chantiersAccessibles });
};

const executeTool = async (
  tool: ReturnType<ReturnType<typeof createGetChantiersSignalesTool>>,
  input: {
    territoire_code: string;
    categories?: TypeAlerteChantier[];
    chantier_ids?: string[];
  },
  messages: ModelMessage[] = [],
): Promise<GetChantiersSignalesOutput> =>
  tool.execute!(input, {
    toolCallId: "test",
    messages,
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

  test("laisse les chantiers qui ont des PVA à get_pva_en_cours", () => {
    // When
    const tool = buildTool({
      queryResult: [],
      territoiresAccessibles: [],
      chantiersAccessibles: [],
    });

    // Then
    expect(tool.description).toContain(
      "les chantiers qui ont des PVA (« quels chantiers ont des PVA ? »), le détail des PVA par indicateur ou par territoire, les PVA à traiter → get_pva_en_cours",
    );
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
});

const CHANTIER_AVEC_PVA = {
  id: "CH-012",
  nom: "CH-012 — France Services",
  meteo: "SOLEIL",
  ecart: null,
  typesAlerte: [
    "estEnAlertePossedePropositionsValeurAvancement",
  ] as TypeAlerteChantier[],
};

const PVA: TypeAlerteChantier =
  "estEnAlertePossedePropositionsValeurAvancement";

describe("createGetChantiersSignalesTool suite vers les PVA", () => {
  test("propose la suite vers les PVA quand la catégorie PVA est demandée et ressort", async () => {
    // Given
    const tool = buildTool({
      queryResult: [CHANTIER_AVEC_PVA],
      territoiresAccessibles: ["REG-53"],
      chantiersAccessibles: ["CH-012"],
    });

    // When
    const result = await executeTool(tool, {
      territoire_code: "REG-53",
      categories: [PVA],
    });

    // Then
    expect(result.suite_pva).toEqual({
      label:
        "Détaille les PVA en cours par indicateur : Bretagne (REG-53) et ses départements",
    });
  });

  test("vise toutes les régions et tous les départements depuis la France", async () => {
    // Given
    const tool = buildTool({
      queryResult: [CHANTIER_AVEC_PVA],
      territoiresAccessibles: ["NAT-FR"],
      chantiersAccessibles: ["CH-012"],
    });

    // When
    const result = await executeTool(tool, {
      territoire_code: "NAT-FR",
      categories: [PVA],
    });

    // Then
    expect(result.suite_pva).toEqual({
      label:
        "Détaille les PVA en cours par indicateur : toutes les régions et tous les départements",
    });
  });

  test("vise le seul département depuis un département", async () => {
    // Given
    const tool = buildTool({
      queryResult: [CHANTIER_AVEC_PVA],
      territoiresAccessibles: ["DEPT-29"],
      chantiersAccessibles: ["CH-012"],
    });

    // When
    const result = await executeTool(tool, {
      territoire_code: "DEPT-29",
      categories: [PVA],
    });

    // Then
    expect(result.suite_pva).toEqual({
      label: "Détaille les PVA en cours par indicateur : Finistère (DEPT-29)",
    });
  });

  test("cite les chantiers demandés dans la suite", async () => {
    // Given
    const tool = buildTool({
      queryResult: [CHANTIER_AVEC_PVA],
      territoiresAccessibles: ["REG-53"],
      chantiersAccessibles: ["CH-012", "CH-047"],
    });

    // When
    const result = await executeTool(tool, {
      territoire_code: "REG-53",
      categories: [PVA],
      chantier_ids: ["CH-012", "CH-047"],
    });

    // Then
    expect(result.suite_pva).toEqual({
      label:
        "Détaille les PVA en cours par indicateur des chantiers CH-012, CH-047 : Bretagne (REG-53) et ses départements",
    });
  });

  test("propose la suite sur tous les signalements dès qu'un chantier est signalé pour une PVA", async () => {
    // Given
    const tool = buildTool({
      queryResult: [CHANTIER_AVEC_PVA],
      territoiresAccessibles: ["REG-53"],
      chantiersAccessibles: ["CH-012"],
    });

    // When
    const result = await executeTool(tool, { territoire_code: "REG-53" });

    // Then
    expect(result.suite_pva).toEqual({
      label:
        "Détaille les PVA en cours par indicateur : Bretagne (REG-53) et ses départements",
    });
  });

  test("ne propose pas de suite quand aucun chantier n'a de PVA", async () => {
    // Given
    const tool = buildTool({
      queryResult: [],
      territoiresAccessibles: ["REG-53"],
      chantiersAccessibles: ["CH-012"],
    });

    // When
    const result = await executeTool(tool, {
      territoire_code: "REG-53",
      categories: [PVA],
    });

    // Then
    expect(result).not.toHaveProperty("suite_pva");
  });

  test("ne propose pas une suite déjà posée dans la conversation", async () => {
    // Given
    const tool = buildTool({
      queryResult: [CHANTIER_AVEC_PVA],
      territoiresAccessibles: ["REG-53"],
      chantiersAccessibles: ["CH-012"],
    });

    // When
    const result = await executeTool(
      tool,
      { territoire_code: "REG-53", categories: [PVA] },
      [
        {
          role: "user",
          content:
            "Détaille les PVA en cours par indicateur : Bretagne (REG-53) et ses départements",
        },
      ],
    );

    // Then
    expect(result).not.toHaveProperty("suite_pva");
  });

  test("remplace la suite par une consigne pour le modèle", async () => {
    // Given
    const tool = buildTool({
      queryResult: [CHANTIER_AVEC_PVA],
      territoiresAccessibles: ["REG-53"],
      chantiersAccessibles: ["CH-012"],
    });
    const output = await executeTool(tool, {
      territoire_code: "REG-53",
      categories: [PVA],
    });

    // When
    const { value } = tool.toModelOutput!({
      toolCallId: "test",
      input: { territoire_code: "REG-53", categories: [PVA] },
      output,
    }) as { value: Record<string, unknown> };

    // Then
    expect(value).not.toHaveProperty("suite_pva");
    expect(value.consigne_suite).toBe(
      "Une suite vers le détail des PVA en cours est affichée par l'interface : ne la propose pas toi-même.",
    );
  });
});
