import { describe, expect, test, vi } from "vitest";
import { mock } from "vitest-mock-extended";
import {
  createGetChantierCommentairesTool,
  getChantierCommentairesInputSchema,
  type GetChantierCommentairesInput,
  type GetChantierCommentairesDetail,
} from "@/server/albert/tools/getChantierCommentaires";
import {
  typesContenuChantier,
  type GetChantierCommentairesQuery,
  type GetChantierCommentairesQueryResult,
  type TypeContenuChantier,
} from "@/server/chantiers/query/GetChantierCommentairesQuery";
import type { TerritoireResolver } from "@/server/albert/domain/TerritoireResolver";
import type { Perimetre } from "@/server/albert/domain/Perimetre";
import type { GetChantiersIdentiteQuery } from "@/server/chantiers/query/GetChantiersIdentiteQuery";
import { personReference } from "@/shared/personne/personReference";

const AUTEUR_ID = "0b3c1f2e-8a4d-4c6b-9e1f-2a3b4c5d6e7f";
const MODIFICATEUR_ID = "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f";
const REFERENCE_AUTEUR = personReference(AUTEUR_ID);

const queryResult: GetChantierCommentairesQueryResult = {
  resultats: [
    {
      territoire_code: "REG-75",
      territoire_nom: "Île-de-France",
      chantier_id: "CH-084",
      commentaires: [
        {
          id: "commentaire-1",
          date_publication: "2026-01-12",
          contenu: "<p>Deux postes vacants.<br>Recrutement engagé.</p>",
          type: "freins_a_lever",
          auteur_creation_id: AUTEUR_ID,
          auteur_modification_id: AUTEUR_ID,
        },
      ],
    },
  ],
  types_non_accessibles: [],
  types_consultes: ["freins_a_lever"],
};

type CommentaireDeLaQuery =
  GetChantierCommentairesQueryResult["resultats"][number]["commentaires"][number];

const commentaire = ({
  date_publication,
  type,
  contenu,
  auteur_creation_id = AUTEUR_ID,
  auteur_modification_id = AUTEUR_ID,
}: Omit<
  CommentaireDeLaQuery,
  "id" | "auteur_creation_id" | "auteur_modification_id"
> &
  Partial<
    Pick<CommentaireDeLaQuery, "auteur_creation_id" | "auteur_modification_id">
  >): CommentaireDeLaQuery => ({
  id: `${type}-${date_publication}`,
  date_publication,
  type,
  contenu,
  auteur_creation_id,
  auteur_modification_id,
});

const resultatAvecCommentaires = (
  commentaires: CommentaireDeLaQuery[],
): GetChantierCommentairesQueryResult => ({
  resultats: [{ ...queryResult.resultats[0], commentaires }],
  types_non_accessibles: [],
  types_consultes: [
    ...new Set(commentaires.map(({ type }) => type as TypeContenuChantier)),
  ],
});

const buildTool = ({
  query,
  territoiresAccessibles,
  chantiersAccessibles,
}: {
  query: GetChantierCommentairesQuery;
  territoiresAccessibles: string[];
  chantiersAccessibles: string[];
}) => {
  const territoireResolver = mock<TerritoireResolver>({
    resoudre: async (perimetre: Perimetre) =>
      perimetre.type === "SELECTION"
        ? perimetre.territoire_codes
        : ["REG-75", "DEPT-75"],
  });
  return createGetChantierCommentairesTool({
    getChantierCommentairesQuery: query,
    territoireResolver,
    getChantiersIdentiteQuery: mock<GetChantiersIdentiteQuery>({
      execute: async () => [
        {
          id: "CH-084",
          nom: "Accélérer la rénovation énergétique",
          axe: "Axe",
          ppg: "PPG",
          ministeres: [],
        },
      ],
    }),
  })({ territoiresAccessibles, chantiersAccessibles });
};

const executeTool = async (
  tool: ReturnType<ReturnType<typeof createGetChantierCommentairesTool>>,
  chantier_id: string,
  perimetre: GetChantierCommentairesInput["perimetre"] = {
    type: "SELECTION",
    territoire_codes: ["REG-75"],
  },
  { avecHistorique = false }: { avecHistorique?: boolean } = {},
): Promise<GetChantierCommentairesDetail> =>
  tool.execute!(
    {
      chantier_id,
      perimetre,
      ...(avecHistorique && { avec_historique: true }),
    },
    {
      toolCallId: "test",
      messages: [],
      abortSignal: undefined,
      context: {},
    },
  ) as Promise<GetChantierCommentairesDetail>;

describe("createGetChantierCommentairesTool execute", () => {
  test("retourne les commentaires d'un chantier accessible en texte, avec le nom du chantier", async () => {
    // Given
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () => queryResult),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    const result = await executeTool(tool, "CH-084");

    // Then
    expect(result).toEqual({
      chantier_nom: "Accélérer la rénovation énergétique",
      resultats: [
        {
          territoire_code: "REG-75",
          territoire_nom: "Île-de-France",
          chantier_id: "CH-084",
          commentaires: [
            {
              type: "freins_a_lever",
              versions: [
                {
                  date_publication: "2026-01-12",
                  contenu: "Deux postes vacants.\nRecrutement engagé.",
                  auteur: REFERENCE_AUTEUR,
                },
              ],
            },
          ],
        },
      ],
      types_non_accessibles: [],
      types_consultes: ["Freins à lever"],
    });
  });

  test("renvoie les libellés des types consultés dans l'ordre du référentiel", async () => {
    // Given
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () => ({
        resultats: [{ ...queryResult.resultats[0], commentaires: [] }],
        types_non_accessibles: [],
        types_consultes: [
          "synthese_des_resultats" as const,
          "commentaires_sur_les_donnees" as const,
          "freins_a_lever" as const,
        ],
      })),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["NAT-FR", "REG-75", "DEPT-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    const result = await executeTool(tool, "CH-084", {
      type: "REGION_ET_SES_DEPARTEMENTS",
      region_code: "REG-75",
    });

    // Then
    expect(result.types_consultes).toEqual([
      "Freins à lever",
      "Commentaires sur les données",
      "Synthèse des résultats",
    ]);
  });

  test("regroupe les versions par type, du type mis à jour le plus récemment au plus ancien", async () => {
    // Given — la query renvoie les commentaires du plus récent au plus ancien
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () =>
        resultatAvecCommentaires([
          commentaire({
            date_publication: "2026-02-26",
            type: "commentaires_sur_les_donnees",
            contenu: "<p>Données v2</p>",
          }),
          commentaire({
            date_publication: "2026-02-20",
            type: "synthese_des_resultats",
            contenu: "<p>Synthèse v2</p>",
          }),
          commentaire({
            date_publication: "2025-03-07",
            type: "commentaires_sur_les_donnees",
            contenu: "<p>Données v1</p>",
          }),
          commentaire({
            date_publication: "2024-12-26",
            type: "synthese_des_resultats",
            contenu: "<p>Synthèse v1</p>",
          }),
        ]),
      ),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    const result = await executeTool(tool, "CH-084", undefined, {
      avecHistorique: true,
    });

    // Then
    expect(result.resultats[0].commentaires).toEqual([
      {
        type: "commentaires_sur_les_donnees",
        versions: [
          {
            date_publication: "2026-02-26",
            contenu: "Données v2",
            auteur: REFERENCE_AUTEUR,
          },
          {
            date_publication: "2025-03-07",
            contenu: "Données v1",
            auteur: REFERENCE_AUTEUR,
          },
        ],
      },
      {
        type: "synthese_des_resultats",
        versions: [
          {
            date_publication: "2026-02-20",
            contenu: "Synthèse v2",
            auteur: REFERENCE_AUTEUR,
          },
          {
            date_publication: "2024-12-26",
            contenu: "Synthèse v1",
            auteur: REFERENCE_AUTEUR,
          },
        ],
      },
    ]);
  });

  test("ne renvoie par défaut que la version en vigueur de chaque commentaire, avec le nombre de versions antérieures", async () => {
    // Given
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () =>
        resultatAvecCommentaires([
          commentaire({
            date_publication: "2026-02-26",
            type: "commentaires_sur_les_donnees",
            contenu: "<p>Données v3</p>",
          }),
          commentaire({
            date_publication: "2026-02-20",
            type: "synthese_des_resultats",
            contenu: "<p>Synthèse</p>",
          }),
          commentaire({
            date_publication: "2025-03-07",
            type: "commentaires_sur_les_donnees",
            contenu: "<p>Données v2</p>",
          }),
          commentaire({
            date_publication: "2024-12-26",
            type: "commentaires_sur_les_donnees",
            contenu: "<p>Données v1</p>",
          }),
        ]),
      ),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    const result = await executeTool(tool, "CH-084");

    // Then
    expect(result.resultats[0].commentaires).toEqual([
      {
        type: "commentaires_sur_les_donnees",
        versions: [
          {
            date_publication: "2026-02-26",
            contenu: "Données v3",
            auteur: REFERENCE_AUTEUR,
          },
        ],
        versions_anterieures: 2,
      },
      {
        type: "synthese_des_resultats",
        versions: [
          {
            date_publication: "2026-02-20",
            contenu: "Synthèse",
            auteur: REFERENCE_AUTEUR,
          },
        ],
      },
    ]);
  });

  test("fusionne les versions consécutives au texte identique en gardant la date la plus récente", async () => {
    // Given — la synthèse est réenregistrée à l'identique (au HTML et aux
    // espaces près), puis réécrite, puis revient à son texte d'origine
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () =>
        resultatAvecCommentaires([
          commentaire({
            date_publication: "2026-02-26",
            type: "synthese_des_resultats",
            contenu: "<p>Enjeux importants.</p>",
          }),
          commentaire({
            date_publication: "2025-03-07",
            type: "synthese_des_resultats",
            contenu: "<p>Enjeux majeurs.</p>",
          }),
          commentaire({
            date_publication: "2024-12-26",
            type: "synthese_des_resultats",
            contenu: "<p>Enjeux  importants.</p>",
          }),
          commentaire({
            date_publication: "2024-11-12",
            type: "synthese_des_resultats",
            contenu: "<div>Enjeux importants.</div>",
          }),
        ]),
      ),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    const result = await executeTool(tool, "CH-084", undefined, {
      avecHistorique: true,
    });

    // Then
    expect(result.resultats[0].commentaires).toEqual([
      {
        type: "synthese_des_resultats",
        versions: [
          {
            date_publication: "2026-02-26",
            contenu: "Enjeux importants.",
            auteur: REFERENCE_AUTEUR,
          },
          {
            date_publication: "2025-03-07",
            contenu: "Enjeux majeurs.",
            auteur: REFERENCE_AUTEUR,
          },
          {
            date_publication: "2024-12-26",
            contenu: "Enjeux  importants.",
            auteur: REFERENCE_AUTEUR,
          },
        ],
      },
    ]);
  });

  test("garde un même texte publié sous deux types différents", async () => {
    // Given
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () =>
        resultatAvecCommentaires([
          commentaire({
            date_publication: "2026-02-26",
            type: "autres_resultats_obtenus",
            contenu: "<p>Campagne de vaccination lancée.</p>",
          }),
          commentaire({
            date_publication: "2026-02-25",
            type: "commentaires_sur_les_donnees",
            contenu: "<p>Campagne de vaccination lancée.</p>",
          }),
        ]),
      ),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    const result = await executeTool(tool, "CH-084");

    // Then
    expect(result.resultats[0].commentaires).toEqual([
      {
        type: "autres_resultats_obtenus",
        versions: [
          {
            date_publication: "2026-02-26",
            contenu: "Campagne de vaccination lancée.",
            auteur: REFERENCE_AUTEUR,
          },
        ],
      },
      {
        type: "commentaires_sur_les_donnees",
        versions: [
          {
            date_publication: "2026-02-25",
            contenu: "Campagne de vaccination lancée.",
            auteur: REFERENCE_AUTEUR,
          },
        ],
      },
    ]);
  });

  test("trie les versions du plus récent au plus ancien, quel que soit l'ordre de la query", async () => {
    // Given — la query renvoie les commentaires dans le désordre, et les deux
    // versions identiques ne se suivent pas
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () =>
        resultatAvecCommentaires([
          commentaire({
            date_publication: "2024-11-12",
            type: "synthese_des_resultats",
            contenu: "<p>Enjeux importants.</p>",
          }),
          commentaire({
            date_publication: "2026-02-26",
            type: "commentaires_sur_les_donnees",
            contenu: "<p>Données v2</p>",
          }),
          commentaire({
            date_publication: "2025-03-07",
            type: "synthese_des_resultats",
            contenu: "<p>Enjeux majeurs.</p>",
          }),
          commentaire({
            date_publication: "2024-12-26",
            type: "synthese_des_resultats",
            contenu: "<p>Enjeux importants.</p>",
          }),
        ]),
      ),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    const result = await executeTool(tool, "CH-084", undefined, {
      avecHistorique: true,
    });

    // Then
    expect(result.resultats[0].commentaires).toEqual([
      {
        type: "commentaires_sur_les_donnees",
        versions: [
          {
            date_publication: "2026-02-26",
            contenu: "Données v2",
            auteur: REFERENCE_AUTEUR,
          },
        ],
      },
      {
        type: "synthese_des_resultats",
        versions: [
          {
            date_publication: "2025-03-07",
            contenu: "Enjeux majeurs.",
            auteur: REFERENCE_AUTEUR,
          },
          {
            date_publication: "2024-12-26",
            contenu: "Enjeux importants.",
            auteur: REFERENCE_AUTEUR,
          },
        ],
      },
    ]);
  });

  test("refuse un chantier non accessible sans appeler la query", async () => {
    // Given — le territoire est accessible, mais pas le chantier
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () => queryResult),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When / Then
    await expect(executeTool(tool, "CH-062")).rejects.toThrow(
      "Accès non autorisé au chantier CH-062",
    );
    expect(query.executeForTerritoires).not.toHaveBeenCalled();
  });

  test("refuse une sélection dont un territoire n'est pas accessible, sans appeler la query", async () => {
    // Given
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () => queryResult),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When / Then
    await expect(
      executeTool(tool, "CH-084", {
        type: "SELECTION",
        territoire_codes: ["REG-75", "REG-53"],
      }),
    ).rejects.toThrow("Accès non autorisé au territoire REG-53");
    expect(query.executeForTerritoires).not.toHaveBeenCalled();
  });

  test("une région et ses départements : interroge la région et ses seuls départements accessibles", async () => {
    // Given — DEPT-75 est résolu mais pas accessible
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () => queryResult),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    await executeTool(tool, "CH-084", {
      type: "REGION_ET_SES_DEPARTEMENTS",
      region_code: "REG-75",
    });

    // Then
    expect(
      vi
        .mocked(query.executeForTerritoires)
        .mock.calls.map(([params]) => params.territoireCodes),
    ).toEqual([["REG-75"]]);
  });

  test("lit tous les territoires du périmètre en un seul appel", async () => {
    // Given
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () => queryResult),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75", "DEPT-75", "NAT-FR"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    await executeTool(tool, "CH-084", {
      type: "REGION_ET_SES_DEPARTEMENTS",
      region_code: "REG-75",
    });

    // Then
    expect(
      vi
        .mocked(query.executeForTerritoires)
        .mock.calls.map(([params]) => params),
    ).toEqual([
      {
        chantierId: "CH-084",
        territoireCodes: ["REG-75", "DEPT-75"],
        types: [...typesContenuChantier],
        inclureCommentairesNationaux: true,
      },
    ]);
  });

  test("cite l'auteur d'une version par sa référence, sans modifie_par quand il l'a aussi modifiée", async () => {
    // Given
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () =>
        resultatAvecCommentaires([
          commentaire({
            date_publication: "2026-02-26",
            type: "freins_a_lever",
            contenu: "<p>Freins</p>",
          }),
        ]),
      ),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    const result = await executeTool(tool, "CH-084");

    // Then
    expect(result.resultats[0].commentaires).toEqual([
      {
        type: "freins_a_lever",
        versions: [
          {
            date_publication: "2026-02-26",
            contenu: "Freins",
            auteur: personReference(AUTEUR_ID),
          },
        ],
      },
    ]);
  });

  test("cite aussi la personne qui a modifié la version quand ce n'est pas l'auteur", async () => {
    // Given
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () =>
        resultatAvecCommentaires([
          commentaire({
            date_publication: "2026-02-26",
            type: "freins_a_lever",
            contenu: "<p>Freins</p>",
            auteur_modification_id: MODIFICATEUR_ID,
          }),
        ]),
      ),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    const result = await executeTool(tool, "CH-084");

    // Then
    expect(result.resultats[0].commentaires[0].versions).toEqual([
      {
        date_publication: "2026-02-26",
        contenu: "Freins",
        auteur: personReference(AUTEUR_ID),
        modifie_par: personReference(MODIFICATEUR_ID),
      },
    ]);
  });

  test("garde l'auteur de la version la plus récente quand des versions identiques sont fusionnées", async () => {
    // Given
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () =>
        resultatAvecCommentaires([
          commentaire({
            date_publication: "2026-02-26",
            type: "freins_a_lever",
            contenu: "<p>Freins</p>",
            auteur_creation_id: MODIFICATEUR_ID,
            auteur_modification_id: MODIFICATEUR_ID,
          }),
          commentaire({
            date_publication: "2025-03-07",
            type: "freins_a_lever",
            contenu: "<p>Freins</p>",
          }),
        ]),
      ),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    const result = await executeTool(tool, "CH-084");

    // Then
    expect(result.resultats[0].commentaires[0].versions).toEqual([
      {
        date_publication: "2026-02-26",
        contenu: "Freins",
        auteur: personReference(MODIFICATEUR_ID),
      },
    ]);
  });

  test("au-delà du seuil de taille, rend les totaux et une consigne à la place des textes", async () => {
    // Given — trois territoires dont deux portent un texte de 60 000
    // caractères, et NAT-FR lu d'office pour ses commentaires nationaux
    const longText = "Texte. ".repeat(8_600);
    const query = mock<GetChantierCommentairesQuery>({
      executeForTerritoires: vi.fn(async () => ({
        resultats: [
          {
            ...queryResult.resultats[0],
            commentaires: [
              commentaire({
                date_publication: "2026-02-26T10:00:00.000Z",
                type: "synthese_des_resultats",
                contenu: longText,
              }),
            ],
          },
          {
            territoire_code: "DEPT-75",
            territoire_nom: "Paris",
            chantier_id: "CH-084",
            commentaires: [
              commentaire({
                date_publication: "2026-03-04T10:00:00.000Z",
                type: "synthese_des_resultats",
                contenu: longText,
              }),
            ],
          },
          {
            territoire_code: "DEPT-77",
            territoire_nom: "Seine-et-Marne",
            chantier_id: "CH-084",
            commentaires: [],
          },
          {
            territoire_code: "NAT-FR",
            territoire_nom: "France",
            chantier_id: "CH-084",
            commentaires: [],
          },
        ],
        types_non_accessibles: ["freins_a_lever" as const],
        types_consultes: ["synthese_des_resultats" as const],
      })),
    });
    const tool = buildTool({
      query,
      territoiresAccessibles: ["REG-75", "DEPT-75", "DEPT-77", "NAT-FR"],
      chantiersAccessibles: ["CH-084"],
    });

    // When
    const result = await executeTool(tool, "CH-084", {
      type: "SELECTION",
      territoire_codes: ["REG-75", "DEPT-75", "DEPT-77"],
    });

    // Then
    expect(result).toEqual({
      message: expect.stringContaining(
        "Ce chantier comporte des commentaires sur 2 des 3 territoires.",
      ),
      consigne: expect.stringContaining("trop volumineux"),
      chantier_nom: "Accélérer la rénovation énergétique",
      vue_d_ensemble: {
        totaux: {
          territoires: 3,
          territoires_avec_commentaire: 2,
          territoires_sans_commentaire: 1,
        },
        par_maille: [
          { maille: "région", territoires: 1, territoires_avec_commentaire: 1 },
          {
            maille: "département",
            territoires: 2,
            territoires_avec_commentaire: 1,
          },
        ],
        par_type: [
          {
            type: "Synthèse des résultats",
            territoires: 2,
            derniere_publication: "2026-03-04",
          },
        ],
        territoires_sans_commentaire: ["Seine-et-Marne"],
      },
      types_non_accessibles: ["freins_a_lever"],
      types_consultes: ["Synthèse des résultats"],
    });
  });
});

describe("getChantierCommentairesInputSchema", () => {
  test.each([
    { type: "TOUTES_REGIONS" },
    { type: "TOUS_DEPARTEMENTS" },
    { type: "FRANCE_ET_SES_REGIONS" },
    { type: "REGION_ET_SES_DEPARTEMENTS", region_code: "REG-53" },
    { type: "SELECTION", territoire_codes: ["REG-53"] },
  ])("accepte le périmètre $type", (perimetre) => {
    // When
    const parsed = getChantierCommentairesInputSchema.safeParse({
      chantier_id: "CH-084",
      perimetre,
    });

    // Then
    expect(parsed.success).toBe(true);
  });
});
