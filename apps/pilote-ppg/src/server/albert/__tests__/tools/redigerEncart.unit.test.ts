import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { mock } from "vitest-mock-extended";
import { convertToModelMessages, generateText, type UIMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { Albert } from "@/server/albert/Albert";
import {
  type DonneesEncart,
  type EncartTerritorialOutput,
  couvertureEncart,
  ecartPourLeSousAgent,
  encartVersModele,
} from "@/server/albert/tools/encart";
import { createRedigerSyntheseTerritoireTool } from "@/server/albert/tools/redigerSyntheseTerritoire";
import {
  createRedigerComparaisonTerritoiresTool,
  redigerComparaisonTerritoiresInputSchema,
} from "@/server/albert/tools/redigerComparaisonTerritoires";
import type { ChantierCollecte } from "@/server/albert/tools/collecteChantiers";
import type { TerritoireResolver } from "@/server/albert/domain/TerritoireResolver";
import type { Perimetre } from "@/server/albert/domain/Perimetre";
import type {
  ChantierResult,
  GetChantiersParams,
  GetChantiersQuery,
} from "@/server/chantiers/query/GetChantiersQuery";
import type { GetChantierIndicateursQuery } from "@/server/chantiers/query/GetChantierIndicateursQuery";
import type { GetTerritoiresIdentiteQuery } from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";
import type { Habilitations } from "@/shared/utilisateur/habilitation/Habilitation.interface";
import { personReference } from "@/shared/personne/personReference";

const DIRECTEUR_PROJET_ID = "0b3c1f2e-8a4d-4c6b-9e1f-2a3b4c5d6e7f";
const RESPONSABLE_LOCAL_ID = "1c4d2f3e-9b5e-4d7c-8f2a-3b4c5d6e7f80";
const COORDINATEUR_ID = "2d5e3a4f-0c6f-4e8d-9a3b-4c5d6e7f8091";
const AUTEUR_SYNTHESE_ID = "3e6f4b5a-1d7a-4f9e-8b4c-5d6e7f8091a2";

vi.mock("@/server/albert/Albert", () => ({
  Albert: { streamSubagentText: vi.fn() },
}));

vi.mock("@/server/dependances", () => ({
  getContainer: () => ({
    resolve: (nom: string) =>
      ({
        getChantiersHabilitesQuery: { execute: async () => ["CH-071"] },
        récupérerStatistiquesAvancementChantiersUseCase: {
          run: async () => ({ médiane: 50 }),
        },
        recupererTauxAvancementTerritoireQuery: {
          executePourTerritoires: async ({
            territoireCodes,
          }: {
            territoireCodes: string[];
          }) =>
            territoireCodes.map((territoire_code) => ({
              territoire_code,
              taux_avancement: 54,
            })),
        },
      })[nom],
  }),
}));

const NOMS: Record<string, string> = {
  "DEPT-59": "Nord",
  "DEPT-33": "Gironde",
  "REG-76": "Occitanie",
  "DEPT-31": "Haute-Garonne",
};

const chantier = (id: string): ChantierResult => ({
  chantier: {
    id,
    nom: `Chantier ${id}`,
    axe: "Axe",
    ppg: "PPG",
    ministeres: [],
    mailles_applicables: ["NAT", "DEPT"],
    directeurs_projet_ids: [DIRECTEUR_PROJET_ID],
  },
  responsables_locaux_ids: [RESPONSABLE_LOCAL_ID],
  coordinateurs_territoriaux_ids: [COORDINATEUR_ID],
  meteo: "ORAGE",
  tendance: "BAISSE",
  ecart: -14,
  taux_avancement: 40,
  est_en_retard: id === "CH-071",
  est_en_difficulte: id === "CH-045",
  synthese: {
    meteo: "ORAGE",
    commentaire: "Deux postes restent vacants.",
    date_meteo: "2026-01-10",
    date_commentaire: "2026-01-12",
    auteur_creation_id: AUTEUR_SYNTHESE_ID,
    auteur_modification_id: AUTEUR_SYNTHESE_ID,
  },
  commentaires: { donnees: null, autresResultats: null },
});

// Le même chantier, tel que la collecte le lit
const chantierCollecte = (id: string): ChantierCollecte => ({
  chantier: {
    id,
    nom: `Chantier ${id}`,
    axe: "Axe",
    ppg: "PPG",
    ministeres: [],
    maille_de_pilotage: "départementale",
    directeurs_projet: [personReference(DIRECTEUR_PROJET_ID)],
  },
  responsables_locaux: [personReference(RESPONSABLE_LOCAL_ID)],
  coordinateurs_territoriaux: [personReference(COORDINATEUR_ID)],
  taux_avancement: 40,
  ecart: -14,
  tendance: "En baisse",
  niveau_de_confiance: "Objectifs compromis",
  est_en_retard: id === "CH-071",
  est_en_difficulte: id === "CH-045",
  synthese: {
    commentaire: "Deux postes restent vacants.",
    date_commentaire: "2026-01-12",
    auteur: personReference(AUTEUR_SYNTHESE_ID),
  },
});

const getChantiersQuery = () =>
  mock<GetChantiersQuery>({
    execute: vi.fn(async (params: GetChantiersParams) =>
      params.territoireCodes.map((territoireCode) => ({
        territoire_code: territoireCode,
        territoire_nom: NOMS[territoireCode] ?? null,
        jalon: params.jalon,
        chantiers: [params.view === "en_retard" ? "CH-071" : "CH-045"]
          .filter((id) => params.chantierIds?.includes(id))
          .map(chantier),
      })),
    ),
  });

const territoireResolver = () =>
  mock<TerritoireResolver>({
    resoudre: vi.fn(async (perimetre: Perimetre) =>
      perimetre.type === "SELECTION"
        ? perimetre.territoire_codes
        : perimetre.type === "REGION_ET_SES_DEPARTEMENTS"
          ? [perimetre.region_code, "DEPT-31"]
          : [],
    ),
  });

const getTerritoiresIdentiteQuery = mock<GetTerritoiresIdentiteQuery>({
  execute: async () =>
    Object.entries(NOMS).map(([code, nom]) => ({
      code,
      nom,
      maille: code.startsWith("REG") ? "REG" : "DEPT",
      code_parent: null,
    })),
});

const habilitations = ({
  chantiers,
  territoires,
}: {
  chantiers: string[];
  territoires: string[];
}) => ({ lecture: { chantiers, territoires } }) as unknown as Habilitations;

const OPTIONS = {
  toolCallId: "appel-1",
  messages: [],
  abortSignal: undefined,
  context: {},
};

const collecter = async (
  sorties: unknown,
): Promise<EncartTerritorialOutput[]> => {
  const resultat: EncartTerritorialOutput[] = [];
  for await (const sortie of sorties as AsyncIterable<EncartTerritorialOutput>) {
    resultat.push(sortie);
  }
  return resultat;
};

// Chaque morceau arrive `intervalleMs` après le précédent
const subagentRedige = (morceaux: string[], intervalleMs = 200) =>
  vi.mocked(Albert.streamSubagentText).mockImplementation(async function* () {
    for (const morceau of morceaux) {
      vi.setSystemTime(Date.now() + intervalleMs);
      yield morceau;
    }
  });

const indicateursQuery = () =>
  mock<GetChantierIndicateursQuery>({
    execute: vi.fn(async ({ chantierId, territoireCode }) => ({
      territoire_code: territoireCode,
      chantier_id: chantierId,
      indicateurs: [
        {
          indicateur_id: `IND-${chantierId.slice(3)}`,
          nom: `Indicateur de ${chantierId}`,
          unite_mesure: "pourcentage",
          valeur_initiale: 40,
          date_valeur_initiale: "2023-01-01",
          valeur_actuelle: 53.25,
          date_valeur_actuelle: "2026-06-30",
          valeur_cible: 60,
          date_valeur_cible: "2026-12-31",
          taux_avancement: 66.25,
          responsables_donnees_ids: [],
        },
      ],
    })),
  });

const syntheseDuNord = ({
  query = getChantiersQuery(),
  chantiers = ["CH-071", "CH-045"],
  getChantierIndicateursQuery = indicateursQuery(),
}: {
  query?: GetChantiersQuery;
  chantiers?: string[];
  getChantierIndicateursQuery?: GetChantierIndicateursQuery;
} = {}) =>
  createRedigerSyntheseTerritoireTool({
    getChantiersQuery: query,
    territoireResolver: territoireResolver(),
    getTerritoiresIdentiteQuery,
    getChantierIndicateursQuery,
  })({ habilitations: habilitations({ chantiers, territoires: ["DEPT-59"] }) });

const DONNEES_DU_NORD: DonneesEncart = {
  taux: [
    {
      territoire_code: "DEPT-59",
      territoire_nom: "Nord",
      jalon: 2025,
      taux_avancement_global: "54%",
      mediane_repartition: "50%",
      position_mediane: "DANS_LA_MEDIANE",
    },
  ],
  chantiers_en_retard: {
    resultats: [
      {
        territoire_code: "DEPT-59",
        territoire_nom: "Nord",
        jalon: 2025,
        chantiers: [chantierCollecte("CH-071")],
      },
    ],
  },
  chantiers_en_difficulte: {
    resultats: [
      {
        territoire_code: "DEPT-59",
        territoire_nom: "Nord",
        jalon: 2025,
        chantiers: [chantierCollecte("CH-045")],
      },
    ],
  },
};

const PERSONNES_DU_NORD = [
  AUTEUR_SYNTHESE_ID,
  DIRECTEUR_PROJET_ID,
  RESPONSABLE_LOCAL_ID,
  COORDINATEUR_ID,
];

const encart = (
  surcharge: Partial<EncartTerritorialOutput>,
): EncartTerritorialOutput => ({
  type: "synthese",
  jalon: 2025,
  date_redaction: "2026-10-27T10:00:00.000Z",
  markdown: "",
  termine: false,
  ...surcharge,
});

type VueRelue = {
  resultats: { chantiers: { commentaire_de_synthese?: string | null }[] }[];
};

/** Les données de l'encart telles que le modèle principal les relit. */
const donneesRelues = (value: string) =>
  JSON.parse(value.split("Données de l'encart : ")[1] ?? "null") as {
    chantiers_en_retard: VueRelue;
    chantiers_en_difficulte: VueRelue;
  };

const synthesesDe = (vue: VueRelue) =>
  vue.resultats.flatMap((resultat) =>
    resultat.chantiers.map((chantier) => chantier.commentaire_de_synthese),
  );

describe("outils de rédaction d'encart", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-27T10:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  test("rédige la synthèse en streaming, en annonçant les personnes que le texte peut citer, puis rend les données", async () => {
    // Given
    subagentRedige(["# Synthèse", " pour le Nord"]);

    // When
    const sorties = await collecter(
      syntheseDuNord().execute!(
        { territoire_code: "DEPT-59", jalon: 2025 },
        OPTIONS,
      ),
    );

    // Then
    expect(sorties).toEqual([
      encart({ markdown: "", personnes: PERSONNES_DU_NORD }),
      encart({ markdown: "# Synthèse", personnes: PERSONNES_DU_NORD }),
      encart({
        markdown: "# Synthèse pour le Nord",
        personnes: PERSONNES_DU_NORD,
      }),
      encart({
        markdown: "# Synthèse pour le Nord",
        termine: true,
        donnees: DONNEES_DU_NORD,
      }),
    ]);
  });

  test("ne rend au modèle que le texte d'un encart en cours de rédaction, sans les personnes annoncées", () => {
    // When
    const sortie = encartVersModele({
      output: encart({ markdown: "# Synthèse", personnes: PERSONNES_DU_NORD }),
    });

    // Then
    expect(sortie).toEqual({ type: "text", value: "# Synthèse" });
  });

  test("regroupe les morceaux rédigés trop rapprochés", async () => {
    // Given
    subagentRedige(["# Synthèse", " pour", " le Nord"], 10);

    // When
    const sorties = await collecter(
      syntheseDuNord().execute!(
        { territoire_code: "DEPT-59", jalon: 2025 },
        OPTIONS,
      ),
    );

    // Then
    expect(sorties.map((sortie) => sortie.markdown)).toEqual([
      "",
      "# Synthèse pour le Nord",
    ]);
  });

  test("passe au sous-agent des données prêtes à recopier, personnes comprises par leur référence, sans les drapeaux ni les commentaires détaillés", async () => {
    // Given
    subagentRedige(["# Synthèse"]);
    const chantierPourLeSousAgent = (id: string) => ({
      id,
      nom: `Chantier ${id}`,
      ecart: "−14 points",
      niveau_de_confiance: "Objectifs compromis",
      tendance: "En baisse",
      commentaire_de_synthese: "Deux postes restent vacants.",
      auteur_synthese: personReference(AUTEUR_SYNTHESE_ID),
      directeurs_projet: [personReference(DIRECTEUR_PROJET_ID)],
      responsables_locaux: [personReference(RESPONSABLE_LOCAL_ID)],
      coordinateurs_territoriaux: [personReference(COORDINATEUR_ID)],
    });

    // When
    await collecter(
      syntheseDuNord().execute!(
        { territoire_code: "DEPT-59", jalon: 2025 },
        OPTIONS,
      ),
    );

    // Then
    expect(
      JSON.parse(vi.mocked(Albert.streamSubagentText).mock.calls[0][0].prompt),
    ).toEqual({
      taux: [{ ...DONNEES_DU_NORD.taux[0], maille: "du département" }],
      chantiers_en_retard: {
        nombre_chantiers: 1,
        resultats: [
          {
            territoire_code: "DEPT-59",
            territoire_nom: "Nord",
            chantiers: [chantierPourLeSousAgent("CH-071")],
          },
        ],
      },
      chantiers_en_difficulte: {
        nombre_chantiers: 1,
        resultats: [
          {
            territoire_code: "DEPT-59",
            territoire_nom: "Nord",
            chantiers: [chantierPourLeSousAgent("CH-045")],
          },
        ],
      },
    });
  });

  test("ne renvoie pas deux fois la fiche d'un chantier en retard et en difficulté", async () => {
    // Given
    subagentRedige(["# Synthèse"]);
    // CH-071 remonte dans les deux vues
    const query = mock<GetChantiersQuery>({
      execute: vi.fn(async (params: GetChantiersParams) =>
        params.territoireCodes.map((territoireCode) => ({
          territoire_code: territoireCode,
          territoire_nom: NOMS[territoireCode] ?? null,
          jalon: params.jalon,
          chantiers: [chantier("CH-071")],
        })),
      ),
    });

    // When
    await collecter(
      syntheseDuNord({ query }).execute!(
        { territoire_code: "DEPT-59", jalon: 2025 },
        OPTIONS,
      ),
    );

    // Then
    expect(
      JSON.parse(vi.mocked(Albert.streamSubagentText).mock.calls[0][0].prompt),
    ).toEqual(
      expect.objectContaining({
        chantiers_en_difficulte: {
          nombre_chantiers: 1,
          resultats: [
            {
              territoire_code: "DEPT-59",
              territoire_nom: "Nord",
              chantiers: [
                {
                  id: "CH-071",
                  nom: "Chantier CH-071",
                  ecart: "−14 points",
                  niveau_de_confiance: "Objectifs compromis",
                  deja_presente_en_retard: true,
                },
              ],
            },
          ],
        },
      }),
    );
  });

  test("passe au sous-agent le nombre de chantiers de chaque vue, le chantier déjà présenté en retard compris", async () => {
    // Given
    subagentRedige(["# Synthèse"]);
    // CH-071 est en retard et en difficulté
    const query = mock<GetChantiersQuery>({
      execute: vi.fn(async (params: GetChantiersParams) =>
        params.territoireCodes.map((territoireCode) => ({
          territoire_code: territoireCode,
          territoire_nom: NOMS[territoireCode] ?? null,
          jalon: params.jalon,
          chantiers: (params.view === "en_retard"
            ? ["CH-071", "CH-012", "CH-033"]
            : ["CH-071", "CH-045"]
          ).map(chantier),
        })),
      ),
    });

    // When
    await collecter(
      syntheseDuNord({
        query,
        chantiers: ["CH-071", "CH-012", "CH-033", "CH-045"],
      }).execute!({ territoire_code: "DEPT-59", jalon: 2025 }, OPTIONS),
    );

    // Then
    const prompt = JSON.parse(
      vi.mocked(Albert.streamSubagentText).mock.calls[0][0].prompt,
    ) as Record<
      "chantiers_en_retard" | "chantiers_en_difficulte",
      { nombre_chantiers: number }
    >;
    expect({
      en_retard: prompt.chantiers_en_retard.nombre_chantiers,
      en_difficulte: prompt.chantiers_en_difficulte.nombre_chantiers,
    }).toEqual({ en_retard: 3, en_difficulte: 2 });
  });

  test("en comparaison, compte une seule fois un chantier présent sur plusieurs territoires", async () => {
    // Given
    subagentRedige(["# Comparaison"]);
    // CH-071 est en retard et CH-045 en difficulté dans le Nord et en Gironde
    const outil = createRedigerComparaisonTerritoiresTool({
      getChantiersQuery: getChantiersQuery(),
      territoireResolver: territoireResolver(),
      getTerritoiresIdentiteQuery,
    })({
      habilitations: habilitations({
        chantiers: ["CH-071", "CH-045"],
        territoires: ["DEPT-59", "DEPT-33"],
      }),
    });

    // When
    await collecter(
      outil.execute!(
        {
          perimetre: {
            type: "SELECTION",
            territoire_codes: ["DEPT-59", "DEPT-33"],
          },
          jalon: 2025,
        },
        OPTIONS,
      ),
    );

    // Then
    const prompt = JSON.parse(
      vi.mocked(Albert.streamSubagentText).mock.calls[0][0].prompt,
    ) as Record<
      "chantiers_en_retard" | "chantiers_en_difficulte",
      { nombre_chantiers: number }
    >;
    expect({
      en_retard: prompt.chantiers_en_retard.nombre_chantiers,
      en_difficulte: prompt.chantiers_en_difficulte.nombre_chantiers,
    }).toEqual({ en_retard: 1, en_difficulte: 1 });
  });

  test("à la demande, ajoute les indicateurs de chaque chantier, prêts à recopier, le pourcentage en %", async () => {
    // Given
    subagentRedige(["# Synthèse"]);
    const getChantierIndicateursQuery = indicateursQuery();

    // When
    const sorties = await collecter(
      syntheseDuNord({ getChantierIndicateursQuery }).execute!(
        { territoire_code: "DEPT-59", jalon: 2025, avec_indicateurs: true },
        OPTIONS,
      ),
    );

    // Then
    expect(getChantierIndicateursQuery.execute).toHaveBeenCalledWith({
      territoireCode: "DEPT-59",
      chantierId: "CH-071",
      jalon: 2025,
    });
    const prompt = JSON.parse(
      vi.mocked(Albert.streamSubagentText).mock.calls[0][0].prompt,
    ) as {
      chantiers_en_retard: {
        resultats: { chantiers: { indicateurs: unknown }[] }[];
      };
    };
    expect(
      prompt.chantiers_en_retard.resultats[0].chantiers[0].indicateurs,
    ).toEqual([
      {
        id: "IND-071",
        nom: "Indicateur de CH-071",
        valeur_initiale: "40 %",
        valeur_actuelle: "53,25 %",
        valeur_cible: "60 %",
        taux_avancement: "66 %",
      },
    ]);
    expect(sorties.at(-1)?.donnees?.indicateurs).toHaveLength(2);
  });

  test("un chantier en retard et en difficulté figure dans les deux vues, ses indicateurs lus une fois", async () => {
    // Given
    subagentRedige(["# Synthèse"]);
    const getChantierIndicateursQuery = indicateursQuery();
    const enRetardEtEnDifficulte = mock<GetChantiersQuery>({
      execute: vi.fn(async (params: GetChantiersParams) =>
        params.territoireCodes.map((territoireCode) => ({
          territoire_code: territoireCode,
          territoire_nom: NOMS[territoireCode] ?? null,
          jalon: params.jalon,
          chantiers: [chantier("CH-071")],
        })),
      ),
    });

    // When
    await collecter(
      syntheseDuNord({
        query: enRetardEtEnDifficulte,
        getChantierIndicateursQuery,
      }).execute!(
        { territoire_code: "DEPT-59", jalon: 2025, avec_indicateurs: true },
        OPTIONS,
      ),
    );

    // Then
    expect(vi.mocked(getChantierIndicateursQuery.execute).mock.calls).toEqual([
      [{ territoireCode: "DEPT-59", chantierId: "CH-071", jalon: 2025 }],
    ]);
    const prompt = JSON.parse(
      vi.mocked(Albert.streamSubagentText).mock.calls[0][0].prompt,
    ) as Record<
      "chantiers_en_retard" | "chantiers_en_difficulte",
      { resultats: { chantiers: { id: string }[] }[] }
    >;
    expect(prompt.chantiers_en_retard.resultats[0].chantiers).toEqual([
      expect.objectContaining({ id: "CH-071" }),
    ]);
    expect(prompt.chantiers_en_difficulte.resultats[0].chantiers).toEqual([
      expect.objectContaining({ id: "CH-071" }),
    ]);
  });

  test("sans demande, ne lit pas les indicateurs", async () => {
    // Given
    subagentRedige(["# Synthèse"]);
    const getChantierIndicateursQuery = indicateursQuery();

    // When
    await collecter(
      syntheseDuNord({ getChantierIndicateursQuery }).execute!(
        { territoire_code: "DEPT-59", jalon: 2025 },
        OPTIONS,
      ),
    );

    // Then
    expect(getChantierIndicateursQuery.execute).not.toHaveBeenCalled();
  });

  test("sans aucun chantier accessible, ne lance pas le sous-agent", async () => {
    // When
    const sorties = await collecter(
      syntheseDuNord({ chantiers: [] }).execute!(
        { territoire_code: "DEPT-59", jalon: 2025 },
        OPTIONS,
      ),
    );

    // Then
    expect(sorties).toEqual([encart({ termine: true, acces_refuse: true })]);
    expect(Albert.streamSubagentText).not.toHaveBeenCalled();
  });

  test("compare des territoires désignés", async () => {
    // Given
    subagentRedige(["# Comparaison"]);
    const outil = createRedigerComparaisonTerritoiresTool({
      getChantiersQuery: getChantiersQuery(),
      territoireResolver: territoireResolver(),
      getTerritoiresIdentiteQuery,
    })({
      habilitations: habilitations({
        chantiers: ["CH-071", "CH-045"],
        territoires: ["DEPT-59", "DEPT-33"],
      }),
    });

    // When
    const sorties = await collecter(
      outil.execute!(
        {
          perimetre: {
            type: "SELECTION",
            territoire_codes: ["DEPT-59", "DEPT-33"],
          },
          jalon: 2025,
        },
        OPTIONS,
      ),
    );

    // Then
    expect(
      sorties.at(-1)?.donnees?.taux.map((taux) => taux.territoire_nom),
    ).toEqual(["Nord", "Gironde"]);
    expect(sorties.at(-1)?.type).toEqual("comparaison");
  });

  test("compare un territoire et ses sous-territoires", async () => {
    // Given
    subagentRedige(["# Comparaison"]);
    const resolver = territoireResolver();
    const outil = createRedigerComparaisonTerritoiresTool({
      getChantiersQuery: getChantiersQuery(),
      territoireResolver: resolver,
      getTerritoiresIdentiteQuery,
    })({
      habilitations: habilitations({
        chantiers: ["CH-071", "CH-045"],
        territoires: ["REG-76"],
      }),
    });

    // When
    const sorties = await collecter(
      outil.execute!(
        {
          perimetre: {
            type: "REGION_ET_SES_DEPARTEMENTS",
            region_code: "REG-76",
          },
          jalon: 2025,
        },
        OPTIONS,
      ),
    );

    // Then
    expect(resolver.resoudre).toHaveBeenCalledWith({
      type: "REGION_ET_SES_DEPARTEMENTS",
      region_code: "REG-76",
    });
    expect(
      sorties.at(-1)?.donnees?.taux.map((taux) => taux.territoire_code),
    ).toEqual(["REG-76", "DEPT-31"]);
  });

  test("prend en charge le rapport, et oriente un graphique vers le dashboard", () => {
    // When
    const outil = createRedigerComparaisonTerritoiresTool({
      getChantiersQuery: getChantiersQuery(),
      territoireResolver: territoireResolver(),
      getTerritoiresIdentiteQuery,
    })({
      habilitations: habilitations({ chantiers: [], territoires: [] }),
    });

    // Then
    expect(outil.description).toContain(
      "l'encart se copie ou se télécharge en PDF",
    );
    expect(outil.description).toContain("create_dashboard");
  });

  test("refuse une sélection d'un seul territoire", () => {
    // When
    const resultat = redigerComparaisonTerritoiresInputSchema.safeParse({
      perimetre: { type: "SELECTION", territoire_codes: ["DEPT-59"] },
      jalon: 2025,
    });

    // Then
    expect(resultat.success).toEqual(false);
  });

  test("rend au modèle le markdown, la couverture et les données, y compris dans l'historique", async () => {
    // Given
    const message: UIMessage = {
      id: "message-1",
      role: "assistant",
      parts: [
        {
          type: "tool-rediger_synthese_territoire",
          toolCallId: "appel-1",
          state: "output-available",
          input: { territoire_code: "DEPT-59", jalon: 2025 },
          output: encart({
            markdown: "# Synthèse pour le Nord",
            termine: true,
            donnees: DONNEES_DU_NORD,
          }),
        },
      ],
    } as UIMessage;

    // When
    const messages = await convertToModelMessages([message], {
      tools: { rediger_synthese_territoire: syntheseDuNord() },
    });

    // Then
    const resultatsOutil = messages.flatMap((modelMessage) =>
      modelMessage.role === "tool"
        ? modelMessage.content.flatMap((part) =>
            part.type === "tool-result" ? [part.output] : [],
          )
        : [],
    );
    expect(resultatsOutil).toEqual([
      {
        type: "text",
        value: expect.stringMatching(
          /^L'encart ci-dessous est déjà affiché à l'utilisateur\. Pour cette demande, ta réponse tient en une seule phrase, qui l'annonce [^\n]+\n\n# Synthèse pour le Nord\n\n---\nContexte pour les questions suivantes\. L'encart ci-dessus est déjà affiché à l'utilisateur : ne le recopie pas\./,
        ),
      },
    ]);
    const [{ value }] = resultatsOutil as { value: string }[];
    expect(value).toContain(
      'Couverture : {"territoires":[{"code":"DEPT-59","nom":"Nord"}],"jalon":2025,',
    );
    expect(value).toContain('Données de l\'encart : {"taux":[');
    expect(value).toContain('"id":"CH-071"');
  });

  test("rend le seul markdown d'un encart sans données", () => {
    // When
    const sortie = encartVersModele({
      output: encart({ markdown: "# Synthèse pour le Nord", termine: true }),
    });

    // Then
    expect(sortie).toEqual({ type: "text", value: "# Synthèse pour le Nord" });
  });

  test("ne rend pas au modèle le texte des commentaires de synthèse longs d'un encart volumineux, et garde les chiffres et les personnes", () => {
    // Given
    const commentaireLong = "Deux postes restent vacants à Lille. ".repeat(20);
    const chantiersEnRetard = Array.from({ length: 12 }, (_, index) => ({
      ...chantierCollecte(`CH-1${index + 10}`),
      synthese: {
        commentaire: commentaireLong,
        date_commentaire: "2026-01-12",
        auteur: personReference(AUTEUR_SYNTHESE_ID),
      },
    }));

    // When
    const { value } = encartVersModele({
      output: encart({
        markdown: "# Synthèse pour le Nord",
        termine: true,
        donnees: {
          ...DONNEES_DU_NORD,
          chantiers_en_retard: {
            resultats: [
              {
                territoire_code: "DEPT-59",
                territoire_nom: "Nord",
                jalon: 2025,
                chantiers: chantiersEnRetard,
              },
            ],
          },
        },
      }),
    });

    // Then
    expect(value).not.toContain("Deux postes restent vacants à Lille.");
    const { chantiers_en_retard, chantiers_en_difficulte } =
      donneesRelues(value);
    expect(synthesesDe(chantiers_en_retard)).toEqual(
      Array.from({ length: 12 }, () =>
        expect.stringMatching(/^\[Texte abrégé/),
      ),
    );
    expect(synthesesDe(chantiers_en_difficulte)).toEqual([
      "Deux postes restent vacants.",
    ]);
    expect(value).toContain('"ecart":"−14 points"');
    expect(value).toContain(personReference(DIRECTEUR_PROJET_ID));
    expect(value).toContain('"texte complet des commentaires de synthèse"');
  });

  test("generateText retient le dernier résultat de l'outil", async () => {
    // Given
    subagentRedige(["# Synthèse", " pour le Nord"]);
    let appels = 0;
    const usage = {
      inputTokens: {
        total: 1,
        noCache: 1,
        cacheRead: undefined,
        cacheWrite: undefined,
      },
      outputTokens: { total: 1, text: 1, reasoning: undefined },
    };
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        appels += 1;
        return appels === 1
          ? {
              content: [
                {
                  type: "tool-call" as const,
                  toolCallId: "appel-1",
                  toolName: "rediger_synthese_territoire",
                  input: JSON.stringify({
                    territoire_code: "DEPT-59",
                    jalon: 2025,
                  }),
                },
              ],
              finishReason: { unified: "tool-calls" as const, raw: undefined },
              usage,
              warnings: [],
            }
          : {
              content: [{ type: "text" as const, text: "Voici la synthèse." }],
              finishReason: { unified: "stop" as const, raw: undefined },
              usage,
              warnings: [],
            };
      },
    });

    // When
    const resultat = await generateText({
      model,
      prompt: "Fais-moi la synthèse du Nord",
      tools: { rediger_synthese_territoire: syntheseDuNord() },
      stopWhen: () => appels >= 2,
    });

    // Then
    expect(
      (resultat.steps[0].toolResults[0].output as EncartTerritorialOutput)
        .termine,
    ).toEqual(true);
  });
  test("au national sans aucun chantier accessible, ne lance pas le sous-agent", async () => {
    // When
    const sorties = await collecter(
      syntheseDuNord({ chantiers: [] }).execute!(
        { territoire_code: "NAT-FR", jalon: 2025 },
        OPTIONS,
      ),
    );

    // Then
    expect(sorties).toEqual([encart({ termine: true, acces_refuse: true })]);
    expect(Albert.streamSubagentText).not.toHaveBeenCalled();
  });

  test("au national, passe au sous-agent que l'analyse en retard est sans objet", async () => {
    // Given
    subagentRedige(["# Synthèse"]);

    // When
    const sorties = await collecter(
      syntheseDuNord().execute!(
        { territoire_code: "NAT-FR", jalon: 2025 },
        OPTIONS,
      ),
    );

    // Then
    expect(sorties.at(-1)?.donnees?.chantiers_en_retard).toEqual({
      resultats: [],
      non_applicable: [
        { territoire_code: "NAT-FR", raison: expect.any(String) },
      ],
    });
  });

  test("en comparaison, rattache l'analyse sans objet au seul territoire national", async () => {
    // Given
    subagentRedige(["# Comparaison"]);
    const outil = createRedigerComparaisonTerritoiresTool({
      getChantiersQuery: getChantiersQuery(),
      territoireResolver: territoireResolver(),
      getTerritoiresIdentiteQuery,
    })({
      habilitations: habilitations({
        chantiers: ["CH-071", "CH-045"],
        territoires: ["DEPT-59"],
      }),
    });

    // When
    const sorties = await collecter(
      outil.execute!(
        {
          perimetre: {
            type: "SELECTION",
            territoire_codes: ["NAT-FR", "DEPT-59"],
          },
          jalon: 2025,
        },
        OPTIONS,
      ),
    );

    // Then
    const enRetard = sorties.at(-1)?.donnees?.chantiers_en_retard;
    expect(
      enRetard?.resultats.map((resultat) => resultat.territoire_code),
    ).toEqual(["DEPT-59"]);
    expect(enRetard?.non_applicable).toEqual([
      { territoire_code: "NAT-FR", raison: expect.any(String) },
    ]);
  });
});

describe("ecartPourLeSousAgent", () => {
  test.each([
    [-14.4, "−14 points"],
    [3, "+3 points"],
    [-1, "−1 point"],
    [0, "0 point"],
    [null, "écart non calculé"],
  ])("écrit %s comme « %s »", (ecart, attendu) => {
    // When
    const ecrit = ecartPourLeSousAgent({ ecart });

    // Then
    expect(ecrit).toEqual(attendu);
  });
});

describe("couvertureEncart", () => {
  test("donne les territoires lus et signale l'absence des indicateurs", () => {
    // When
    const couverture = couvertureEncart({
      jalon: 2025,
      donnees: DONNEES_DU_NORD,
    });

    // Then
    expect(couverture).toEqual({
      territoires: [{ code: "DEPT-59", nom: "Nord" }],
      jalon: 2025,
      contient: [
        "taux d'avancement et position face à la médiane",
        "chantiers en retard et en difficulté : écart, niveau de confiance, tendance, commentaire de synthèse",
      ],
      ne_contient_pas: [
        "indicateurs",
        "commentaires typés (sur les données, actions, résultats, freins)",
        "objectifs",
        "chantiers ni en retard ni en difficulté",
        "autres territoires, dont les départements d'une région, et autres jalons",
      ],
    });
  });

  test("signale l'absence du texte complet des commentaires d'un encart volumineux", () => {
    // When
    const couverture = couvertureEncart({
      jalon: 2025,
      donnees: DONNEES_DU_NORD,
      abridged: true,
    });

    // Then
    expect(couverture).toEqual({
      territoires: [{ code: "DEPT-59", nom: "Nord" }],
      jalon: 2025,
      contient: [
        "taux d'avancement et position face à la médiane",
        "chantiers en retard et en difficulté : écart, niveau de confiance, tendance, résumé du commentaire de synthèse",
      ],
      ne_contient_pas: [
        "indicateurs",
        "texte complet des commentaires de synthèse",
        "commentaires typés (sur les données, actions, résultats, freins)",
        "objectifs",
        "chantiers ni en retard ni en difficulté",
        "autres territoires, dont les départements d'une région, et autres jalons",
      ],
    });
  });

  test("compte les indicateurs parmi le contenu quand l'encart les a lus", () => {
    // When
    const couverture = couvertureEncart({
      jalon: 2025,
      donnees: { ...DONNEES_DU_NORD, indicateurs: [] },
    });

    // Then
    expect(couverture).toEqual(
      expect.objectContaining({
        contient: expect.arrayContaining([
          "valeurs des indicateurs de ces chantiers",
        ]),
        ne_contient_pas: expect.not.arrayContaining(["indicateurs"]),
      }),
    );
  });
});
