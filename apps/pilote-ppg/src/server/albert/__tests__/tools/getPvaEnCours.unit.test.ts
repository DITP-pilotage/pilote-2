import { describe, expect, test } from "vitest";
import { convertToModelMessages, type UIMessage } from "ai";
import { mock } from "vitest-mock-extended";
import {
  createGetPvaEnCoursTool,
  getPvaEnCoursInputSchema,
} from "@/server/albert/tools/getPvaEnCours";
import {
  pvaEnCoursVersModele,
  type GetPvaEnCoursOutput,
} from "@/server/albert/tools/sortiePvaEnCours";
import type {
  GetPvaEnCoursQuery,
  LignePvaEnCours,
} from "@/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery";
import type { GetIndicateursIdentiteQuery } from "@/server/chantiers/query/GetIndicateursIdentiteQuery";
import type { GetTerritoiresIdentiteQuery } from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";
import type { TerritoireResolver } from "@/server/albert/domain/TerritoireResolver";
import type { Perimetre } from "@/server/albert/domain/Perimetre";
import { getAnneeDateDeBascule } from "@/components/_commons/IndicateursChantier/Bloc/ValeurEtDate/getAnneeDateDeBascule";
import { configuration } from "@/config";

const JALON = getAnneeDateDeBascule(
  new Date(),
  configuration().dateBasculeAffichageValeursAnneePrecedente,
);

const ligne = (
  surcharge: Pick<
    LignePvaEnCours,
    "chantierId" | "indicateurId" | "territoireCode"
  >,
): LignePvaEnCours => ({
  chantierNom: `Chantier ${surcharge.chantierId}`,
  indicateurNom: `Indicateur ${surcharge.indicateurId}`,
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

const LIGNES = [
  ligne({
    chantierId: "CH-012",
    indicateurId: "IND-245",
    territoireCode: "DEPT-29",
  }),
  ligne({
    chantierId: "CH-012",
    indicateurId: "IND-246",
    territoireCode: "REG-53",
  }),
];

const buildTool = ({
  lignes = LIGNES,
  territoiresAccessibles = ["NAT-FR", "REG-53", "DEPT-29"],
  chantiersAccessibles = ["CH-012", "CH-018"],
}: {
  lignes?: LignePvaEnCours[];
  territoiresAccessibles?: string[];
  chantiersAccessibles?: string[];
} = {}) => {
  const getPvaEnCoursQuery = mock<GetPvaEnCoursQuery>();
  getPvaEnCoursQuery.execute.mockResolvedValue(lignes);
  const getIndicateursIdentiteQuery = mock<GetIndicateursIdentiteQuery>();
  getIndicateursIdentiteQuery.execute.mockResolvedValue([]);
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
  const territoireResolver = mock<TerritoireResolver>();
  territoireResolver.resoudre.mockImplementation(
    async (perimetre: Perimetre) =>
      perimetre.type === "SELECTION"
        ? perimetre.territoire_codes
        : ["NAT-FR", "REG-53", "DEPT-29"],
  );
  const tool = createGetPvaEnCoursTool({
    getPvaEnCoursQuery,
    getIndicateursIdentiteQuery,
    getTerritoiresIdentiteQuery,
    territoireResolver,
  })({ territoiresAccessibles, chantiersAccessibles });
  return { tool, getPvaEnCoursQuery, territoireResolver };
};

const executeTool = async (
  tool: ReturnType<ReturnType<typeof createGetPvaEnCoursTool>>,
  input: {
    chantier_ids?: string[];
    indicateur_ids?: string[];
    perimetre?: Perimetre;
  } = {},
): Promise<GetPvaEnCoursOutput> =>
  tool.execute!(getPvaEnCoursInputSchema.parse(input), {
    toolCallId: "appel-1",
    messages: [],
    abortSignal: undefined,
    context: {},
  }) as Promise<GetPvaEnCoursOutput>;

describe("get_pva_en_cours", () => {
  test("interroge tous les territoires accessibles par défaut, au jalon par défaut", async () => {
    // Given
    const { tool, getPvaEnCoursQuery } = buildTool();

    // When
    await executeTool(tool);

    // Then
    expect(getPvaEnCoursQuery.execute).toHaveBeenCalledWith({
      chantierIds: ["CH-012", "CH-018"],
      territoireCodes: ["NAT-FR", "REG-53", "DEPT-29"],
      jalon: JALON,
    });
  });

  test("renvoie le résumé et le détail", async () => {
    // Given
    const { tool } = buildTool();

    // When
    const result = await executeTool(tool);

    // Then
    expect(result).toEqual({
      resume: {
        perimetre: "tous vos territoires",
        nombre_pva: 2,
        dont_reception_accusee: 0,
        chantiers: [
          {
            chantier: "CH-012 · Chantier CH-012",
            nombre_pva: 2,
            indicateurs: [
              {
                indicateur: "IND-245 · Indicateur IND-245",
                nationale: 0,
                régionale: 0,
                départementale: 1,
              },
              {
                indicateur: "IND-246 · Indicateur IND-246",
                nationale: 0,
                régionale: 1,
                départementale: 0,
              },
            ],
          },
        ],
      },
      detail: {
        perimetre: "tous vos territoires",
        lignes: [
          expect.objectContaining({
            indicateur_id: "IND-245",
            territoire_code: "DEPT-29",
          }),
          expect.objectContaining({
            indicateur_id: "IND-246",
            territoire_code: "REG-53",
          }),
        ],
      },
    });
  });

  test("refuse un territoire inaccessible sans interroger la requête", async () => {
    // Given
    const { tool, getPvaEnCoursQuery } = buildTool();

    // When
    const result = await executeTool(tool, {
      perimetre: { type: "SELECTION", territoire_codes: ["DEPT-75"] },
    });

    // Then
    expect(result).toEqual({ acces_refuse: true });
    expect(getPvaEnCoursQuery.execute).not.toHaveBeenCalled();
  });

  test("signale les chantiers non accessibles", async () => {
    // Given
    const { tool } = buildTool();

    // When
    const result = await executeTool(tool, {
      chantier_ids: ["CH-012", "CH-099"],
    });

    // Then
    expect(result).toEqual(
      expect.objectContaining({ chantiers_non_accessibles: ["CH-099"] }),
    );
  });

  test("liste les chantiers demandés sans PVA en cours", async () => {
    // Given
    const { tool } = buildTool();

    // When
    const result = await executeTool(tool, {
      chantier_ids: ["CH-012", "CH-018"],
    });

    // Then
    expect(result).toEqual(
      expect.objectContaining({
        resume: expect.objectContaining({ sans_pva_en_cours: ["CH-018"] }),
      }),
    );
  });

  test("n'a pas de nombres par maille sur un seul territoire", async () => {
    // Given
    const { tool } = buildTool({ lignes: [LIGNES[0]!] });

    // When
    const result = await executeTool(tool, {
      perimetre: { type: "SELECTION", territoire_codes: ["DEPT-29"] },
    });

    // Then
    expect(result).toEqual(
      expect.objectContaining({
        resume: expect.objectContaining({
          perimetre: "Finistère",
          chantiers: [
            {
              chantier: "CH-012 · Chantier CH-012",
              nombre_pva: 1,
              indicateurs: [{ indicateur: "IND-245 · Indicateur IND-245" }],
            },
          ],
        }),
      }),
    );
  });

  test("branche toModelOutput sur pvaEnCoursVersModele", () => {
    // When
    const { tool } = buildTool();

    // Then
    expect(tool.toModelOutput).toBe(pvaEnCoursVersModele);
  });

  test("décrit l'aiguillage des PVA", () => {
    // When
    const { tool } = buildTool();

    // Then
    expect(tool.description).toContain("en attente de décision");
    expect(tool.description).toContain("get_chantiers_signales");
    expect(tool.description).toContain("get_historique_indicateur");
    expect(tool.description).toContain("consulter_centre_aide");
    expect(tool.description).toContain("tu ne les reçois pas");
  });

  test("interroge tous les territoires quand la demande ne vise que la France, qui n'a jamais de PVA", async () => {
    // Given
    const { tool, getPvaEnCoursQuery } = buildTool();

    // When
    const result = await executeTool(tool, {
      perimetre: { type: "SELECTION", territoire_codes: ["NAT-FR"] },
    });

    // Then
    expect(getPvaEnCoursQuery.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        territoireCodes: ["NAT-FR", "REG-53", "DEPT-29"],
      }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        resume: expect.objectContaining({ perimetre: "tous vos territoires" }),
      }),
    );
  });

  test("répond aux chantiers qui ont des PVA et laisse les signalements et l'historique à leurs outils", () => {
    // When
    const { tool } = buildTool();

    // Then
    expect(tool.description).toContain(
      "« quels chantiers ont des PVA ? », « quels chantiers ont une proposition en attente ? »",
    );
    expect(tool.description).toContain(
      "les chantiers signalés, en alerte, à surveiller → get_chantiers_signales",
    );
    expect(tool.description).toContain(
      "« quelles propositions ont été faites »",
    );
  });

  test("interroge la région et ses départements quand la demande ne vise qu'une région", async () => {
    // Given
    const { tool, territoireResolver } = buildTool();

    // When
    const result = await executeTool(tool, {
      perimetre: { type: "SELECTION", territoire_codes: ["REG-53"] },
    });

    // Then
    expect(territoireResolver.resoudre).toHaveBeenCalledWith({
      type: "REGION_ET_SES_DEPARTEMENTS",
      region_code: "REG-53",
    });
    expect(result).toEqual(
      expect.objectContaining({
        resume: expect.objectContaining({
          perimetre: "Bretagne et ses départements",
        }),
      }),
    );
  });

  test("ne rend au modèle ni détail ni auteur quand la conversation est rejouée", async () => {
    // Given
    const { tool } = buildTool();
    const output = await executeTool(tool);
    const message = {
      id: "message-1",
      role: "assistant",
      parts: [
        {
          type: "tool-get_pva_en_cours",
          toolCallId: "appel-1",
          state: "output-available",
          input: {},
          output,
        },
      ],
    } as UIMessage;

    // When
    const messages = await convertToModelMessages([message], {
      tools: { get_pva_en_cours: tool },
    });

    // Then
    const resultatsOutil = JSON.stringify(
      messages.flatMap((modelMessage) =>
        modelMessage.role === "tool"
          ? modelMessage.content.flatMap((part) =>
              part.type === "tool-result" ? [part.output] : [],
            )
          : [],
      ),
    );
    expect(resultatsOutil).toContain("tous vos territoires");
    expect(resultatsOutil).not.toContain("Marie Dupont");
    expect(resultatsOutil).not.toContain('\\"detail\\"');
    expect(resultatsOutil).not.toContain('"detail"');
  });
});
