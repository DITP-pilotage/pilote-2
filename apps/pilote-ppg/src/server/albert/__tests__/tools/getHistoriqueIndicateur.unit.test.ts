import { mock } from "vitest-mock-extended";
import {
  createGetHistoriqueIndicateurTool,
  getHistoriqueIndicateurInputSchema,
  type GetHistoriqueIndicateurOutput,
} from "@/server/albert/tools/getHistoriqueIndicateur";
import type { GetIndicateurContexteQuery } from "@/server/chantiers/query/GetIndicateurContexteQuery";
import type { GetHistoriqueIndicateurTerritoireQuery } from "@/server/chantiers/query/GetHistoriqueIndicateurTerritoireQuery";

const contexteParDefaut = {
  id: "IND-001",
  nom: "Indicateur test",
  description: null,
  uniteMesure: "%",
  chantier: { id: "CH-001", nom: "Chantier test" },
  mailleNatAgregee: false,
  mailleRegAgregee: false,
  parametrageValeurAffichee: null,
};

const executeTool = async (
  tool: ReturnType<ReturnType<typeof createGetHistoriqueIndicateurTool>>,
  input: {
    indicateur_id: string;
    territoire_code: string;
    date_debut?: string;
    date_fin?: string;
    type_filtre?: "TOUS" | "PROPOSITIONS";
  },
): Promise<GetHistoriqueIndicateurOutput> =>
  tool.execute!(getHistoriqueIndicateurInputSchema.parse(input), {
    toolCallId: "test",
    messages: [],
    abortSignal: undefined,
    context: {},
  }) as Promise<GetHistoriqueIndicateurOutput>;

describe("getHistoriqueIndicateurInputSchema", () => {
  it.each(["2024", "janvier 2024", "2024-13-01", "not-a-date"])(
    "rejette une date_debut mal formée : %s",
    (dateInvalide) => {
      const result = getHistoriqueIndicateurInputSchema.safeParse({
        indicateur_id: "IND-001",
        territoire_code: "DEPT-75",
        date_debut: dateInvalide,
      });

      expect(result.success).toBe(false);
    },
  );

  it("accepte une date_debut au format ISO", () => {
    const result = getHistoriqueIndicateurInputSchema.safeParse({
      indicateur_id: "IND-001",
      territoire_code: "DEPT-75",
      date_debut: "2024-01-01",
    });

    expect(result.success).toBe(true);
  });
});

describe("createGetHistoriqueIndicateurTool execute", () => {
  it("retourne introuvable quand l'indicateur n'existe pas", async () => {
    // Given
    const getIndicateurContexteQuery = mock<GetIndicateurContexteQuery>({
      execute: async () => null,
    });
    const getHistoriqueIndicateurTerritoireQuery =
      mock<GetHistoriqueIndicateurTerritoireQuery>();
    const tool = createGetHistoriqueIndicateurTool({
      getIndicateurContexteQuery,
      getHistoriqueIndicateurTerritoireQuery,
    })({
      territoiresAccessibles: ["NAT-FR", "REG-11", "DEPT-75"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, {
      indicateur_id: "IND-INEXISTANT",
      territoire_code: "DEPT-75",
    });

    // Then
    expect(result).toEqual({
      indicateur: null,
      introuvable: true,
    });
  });

  it.each([
    ["NAT-FR", "NAT", { mailleNatAgregee: true, mailleRegAgregee: false }],
    ["REG-11", "REG", { mailleNatAgregee: false, mailleRegAgregee: true }],
  ])(
    "bloque l'historique et n'appelle pas la query quand l'indicateur est agrégé à la maille %s",
    async (territoireCode, _maille, drapeaux) => {
      // Given
      const getIndicateurContexteQuery = mock<GetIndicateurContexteQuery>({
        execute: async () => ({ ...contexteParDefaut, ...drapeaux }),
      });
      const getHistoriqueIndicateurTerritoireQuery =
        mock<GetHistoriqueIndicateurTerritoireQuery>();
      const tool = createGetHistoriqueIndicateurTool({
        getIndicateurContexteQuery,
        getHistoriqueIndicateurTerritoireQuery,
      })({
        territoiresAccessibles: ["NAT-FR", "REG-11", "DEPT-75"],
        chantiersAccessibles: ["CH-001"],
      });

      // When
      const result = await executeTool(tool, {
        indicateur_id: "IND-001",
        territoire_code: territoireCode,
      });

      // Then
      expect(result).toEqual({
        indicateur: {
          id: "IND-001",
          nom: "Indicateur test",
          unite_mesure: "%",
        },
        territoire_code: territoireCode,
        agrege_bloque: true,
      });
      expect(
        getHistoriqueIndicateurTerritoireQuery.execute,
      ).not.toHaveBeenCalled();
    },
  );

  it("demande une précision de période quand le volume dépasse le seuil, sans plage fournie", async () => {
    // Given
    const getIndicateurContexteQuery = mock<GetIndicateurContexteQuery>({
      execute: async () => contexteParDefaut,
    });
    const getHistoriqueIndicateurTerritoireQuery =
      mock<GetHistoriqueIndicateurTerritoireQuery>({
        execute: async () => ({
          nombreEvenements: 101,
          dateMin: "2020-01-01",
          dateMax: "2020-02-10",
          groupes: [],
        }),
      });
    const tool = createGetHistoriqueIndicateurTool({
      getIndicateurContexteQuery,
      getHistoriqueIndicateurTerritoireQuery,
    })({
      territoiresAccessibles: ["NAT-FR", "REG-11", "DEPT-75"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, {
      indicateur_id: "IND-001",
      territoire_code: "DEPT-75",
    });

    // Then
    expect(result).toEqual({
      indicateur: { id: "IND-001", nom: "Indicateur test", unite_mesure: "%" },
      territoire_code: "DEPT-75",
      besoin_precision: {
        nombre_evenements: 101,
        date_evenement_la_plus_ancienne: "2020-01-01",
        date_evenement_la_plus_recente: "2020-02-10",
      },
    });
  });

  it("demande quand même une précision de période quand une plage est fournie mais dépasse encore le seuil", async () => {
    // Given
    const getIndicateurContexteQuery = mock<GetIndicateurContexteQuery>({
      execute: async () => contexteParDefaut,
    });
    const getHistoriqueIndicateurTerritoireQuery =
      mock<GetHistoriqueIndicateurTerritoireQuery>({
        execute: async () => ({
          nombreEvenements: 101,
          dateMin: "2024-01-01",
          dateMax: "2024-02-10",
          groupes: [],
        }),
      });
    const tool = createGetHistoriqueIndicateurTool({
      getIndicateurContexteQuery,
      getHistoriqueIndicateurTerritoireQuery,
    })({
      territoiresAccessibles: ["NAT-FR", "REG-11", "DEPT-75"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, {
      indicateur_id: "IND-001",
      territoire_code: "DEPT-75",
      date_debut: "2024-01-01",
      date_fin: "2024-12-31",
    });

    // Then
    expect(result).toEqual({
      indicateur: { id: "IND-001", nom: "Indicateur test", unite_mesure: "%" },
      territoire_code: "DEPT-75",
      besoin_precision: {
        nombre_evenements: 101,
        date_evenement_la_plus_ancienne: "2024-01-01",
        date_evenement_la_plus_recente: "2024-02-10",
      },
    });
  });

  it("retourne les groupes tels que fournis par la query quand le volume est sous le seuil", async () => {
    // Given
    const getIndicateurContexteQuery = mock<GetIndicateurContexteQuery>({
      execute: async () => contexteParDefaut,
    });
    const getHistoriqueIndicateurTerritoireQuery =
      mock<GetHistoriqueIndicateurTerritoireQuery>({
        execute: async () => ({
          nombreEvenements: 1,
          dateMin: "2024-01-01",
          dateMax: "2024-01-01",
          groupes: [
            {
              date_valeur: "01/2024",
              evenements: [
                {
                  ordre: 1,
                  date_creation: "15/01/2024 12:00",
                  description:
                    "Import direct par la direction de projet : première valeur d'avancement enregistrée pour cette date. Nouvelle valeur importée dans PILOTE : 10.",
                  categorie: "IMPORT",
                },
              ],
            },
          ],
        }),
      });
    const tool = createGetHistoriqueIndicateurTool({
      getIndicateurContexteQuery,
      getHistoriqueIndicateurTerritoireQuery,
    })({
      territoiresAccessibles: ["NAT-FR", "REG-11", "DEPT-75"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, {
      indicateur_id: "IND-001",
      territoire_code: "DEPT-75",
      date_debut: "2024-01-01",
      date_fin: "2024-12-31",
    });

    // Then
    expect(result).toEqual({
      indicateur: { id: "IND-001", nom: "Indicateur test", unite_mesure: "%" },
      territoire_code: "DEPT-75",
      groupes: [
        {
          date_valeur: "01/2024",
          evenements: [
            {
              ordre: 1,
              date_creation: "15/01/2024 12:00",
              description:
                "Import direct par la direction de projet : première valeur d'avancement enregistrée pour cette date. Nouvelle valeur importée dans PILOTE : 10.",
              categorie: "IMPORT",
            },
          ],
        },
      ],
    });
  });

  it("ajoute la construction de la valeur affichée quand la valeur affichée diffère de la valeur importée", async () => {
    // Given
    const explicationValeurAffichee =
      "La valeur affichée dans PILOTE est la somme des valeurs importées depuis janvier de l'année, jusqu'à la date de la valeur.";
    const getIndicateurContexteQuery = mock<GetIndicateurContexteQuery>({
      execute: async () => ({
        ...contexteParDefaut,
        parametrageValeurAffichee: { decumul: "_", cumul: "from_year_start" },
      }),
    });
    const evenementImport = {
      ordre: 1,
      date_creation: "15/02/2024 12:00",
      description:
        "Import direct par la direction de projet : première valeur d'avancement enregistrée pour cette date. Nouvelle valeur importée dans PILOTE : 50.",
      categorie: "IMPORT" as const,
    };
    const getHistoriqueIndicateurTerritoireQuery =
      mock<GetHistoriqueIndicateurTerritoireQuery>({
        execute: async () => ({
          nombreEvenements: 2,
          dateMin: "2024-02-01",
          dateMax: "2024-03-01",
          groupes: [
            { date_valeur: "02/2024", evenements: [evenementImport] },
            { date_valeur: "03/2024", evenements: [evenementImport] },
          ],
        }),
      });
    const tool = createGetHistoriqueIndicateurTool({
      getIndicateurContexteQuery,
      getHistoriqueIndicateurTerritoireQuery,
    })({
      territoiresAccessibles: ["DEPT-75"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, {
      indicateur_id: "IND-001",
      territoire_code: "DEPT-75",
    });

    // Then
    expect(result).toEqual({
      indicateur: { id: "IND-001", nom: "Indicateur test", unite_mesure: "%" },
      territoire_code: "DEPT-75",
      construction_valeur_affichee: explicationValeurAffichee,
      groupes: [
        { date_valeur: "02/2024", evenements: [evenementImport] },
        { date_valeur: "03/2024", evenements: [evenementImport] },
      ],
    });
  });

  it("passe les 9 types PROPOSITION_VALEUR_* à la query quand type_filtre vaut PROPOSITIONS", async () => {
    // Given
    const getIndicateurContexteQuery = mock<GetIndicateurContexteQuery>({
      execute: async () => contexteParDefaut,
    });
    const getHistoriqueIndicateurTerritoireQuery =
      mock<GetHistoriqueIndicateurTerritoireQuery>({
        execute: vi.fn(async () => ({
          nombreEvenements: 0,
          dateMin: null,
          dateMax: null,
          groupes: [],
        })),
      });
    const tool = createGetHistoriqueIndicateurTool({
      getIndicateurContexteQuery,
      getHistoriqueIndicateurTerritoireQuery,
    })({
      territoiresAccessibles: ["NAT-FR", "REG-11", "DEPT-75"],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    await executeTool(tool, {
      indicateur_id: "IND-001",
      territoire_code: "DEPT-75",
      type_filtre: "PROPOSITIONS",
    });

    // Then
    expect(getHistoriqueIndicateurTerritoireQuery.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        typesEvenement: [
          "PROPOSITION_VALEUR_CREEE",
          "PROPOSITION_VALEUR_MODIFIEE",
          "PROPOSITION_VALEUR_SUPPRIMEE",
          "PROPOSITION_VALEUR_REFUSEE",
          "PROPOSITION_VALEUR_ACCUSEE_RECEPTION",
          "PROPOSITION_VALEUR_ACCEPTEE",
          "PROPOSITION_VALEUR_IGNOREE_VALEUR_MODIFIEE",
          "PROPOSITION_VALEUR_IGNOREE_VALEUR_HISTORISEE",
          "PROPOSITION_VALEUR_ACCEPTEE_AVEC_MODIFICATION",
        ],
      }),
    );
  });

  it("rejette un territoire non accessible sans appeler la query de contexte", async () => {
    // Given
    const getIndicateurContexteQuery = mock<GetIndicateurContexteQuery>();
    const getHistoriqueIndicateurTerritoireQuery =
      mock<GetHistoriqueIndicateurTerritoireQuery>();
    const tool = createGetHistoriqueIndicateurTool({
      getIndicateurContexteQuery,
      getHistoriqueIndicateurTerritoireQuery,
    })({
      territoiresAccessibles: ["NAT-FR", "REG-11", "DEPT-75"],
      chantiersAccessibles: ["CH-001"],
    });

    // When / Then
    await expect(
      executeTool(tool, {
        indicateur_id: "IND-001",
        territoire_code: "DEPT-INACCESSIBLE",
      }),
    ).rejects.toThrow("Accès non autorisé au territoire DEPT-INACCESSIBLE");
    expect(getIndicateurContexteQuery.execute).not.toHaveBeenCalled();
  });

  it("rejette un chantier non accessible", async () => {
    // Given
    const getIndicateurContexteQuery = mock<GetIndicateurContexteQuery>({
      execute: async () => ({
        ...contexteParDefaut,
        chantier: { id: "CH-INACCESSIBLE", nom: "Chantier test" },
      }),
    });
    const getHistoriqueIndicateurTerritoireQuery =
      mock<GetHistoriqueIndicateurTerritoireQuery>();
    const tool = createGetHistoriqueIndicateurTool({
      getIndicateurContexteQuery,
      getHistoriqueIndicateurTerritoireQuery,
    })({
      territoiresAccessibles: ["NAT-FR", "REG-11", "DEPT-75"],
      chantiersAccessibles: ["CH-001"],
    });

    // When / Then
    await expect(
      executeTool(tool, {
        indicateur_id: "IND-001",
        territoire_code: "DEPT-75",
      }),
    ).rejects.toThrow("Accès non autorisé au chantier CH-INACCESSIBLE");
    expect(
      getHistoriqueIndicateurTerritoireQuery.execute,
    ).not.toHaveBeenCalled();
  });
});

describe("createGetHistoriqueIndicateurTool description", () => {
  const tool = createGetHistoriqueIndicateurTool({
    getIndicateurContexteQuery: mock<GetIndicateurContexteQuery>(),
    getHistoriqueIndicateurTerritoireQuery:
      mock<GetHistoriqueIndicateurTerritoireQuery>(),
  })({ territoiresAccessibles: [], chantiersAccessibles: [] });

  it("ne promet pas l'auteur d'une modification, qu'il ne renvoie pas", () => {
    expect(tool.description).not.toContain("qui a modifié cette valeur ?");
  });

  it("renvoie les PVA en cours vers leur outil", () => {
    expect(tool.description).toContain("get_pva_en_cours");
  });

  it("prend les propositions faites sur un indicateur, passées comprises", () => {
    expect(tool.description).toContain(
      "« quelles propositions ont été faites sur cet indicateur ? »",
    );
  });
});
