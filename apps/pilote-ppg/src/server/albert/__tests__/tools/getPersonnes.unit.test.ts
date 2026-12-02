import { describe, expect, test } from "vitest";
import { mock } from "vitest-mock-extended";
import {
  createGetPersonnesTool,
  type GetPersonnesInput,
  getPersonnesInputSchema,
} from "@/server/albert/tools/getPersonnes";
import {
  type GetPersonnesOutput,
  personnesVersModele,
} from "@/server/albert/tools/sortiePersonnes";
import type {
  AffectationTerritoire,
  GetPersonnesQuery,
  GetPersonnesResult,
} from "@/server/albert/queries/GetPersonnesQuery";
import type { GetTerritoiresIdentiteQuery } from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";
import type { TerritoireResolver } from "@/server/albert/domain/TerritoireResolver";
import type { Perimetre } from "@/server/albert/domain/Perimetre";
import { personReference } from "@/shared/personne/personReference";

const DIRECTRICE_ID = "0b3c1f2e-8a4d-4c6b-9e1f-2a3b4c5d6e7f";
const RESPONSABLE_BRETAGNE_ID = "1c4d2f3e-9b5e-4d7c-8f2a-3b4c5d6e7f80";
const RESPONSABLE_MORBIHAN_ID = "2d5e3a4f-0c6f-4e8d-9a3b-4c5d6e7f8091";
const COORDINATRICE_ID = "3e6f4b5a-1d7a-4f9e-8b4c-5d6e7f8091a2";

const URGENCES = { id: "CH-005", nom: "Désengorger les urgences" };
const FIBRE = { id: "CH-019", nom: "Déployer le très haut débit" };

const BRETAGNE = { code: "REG-53", nom: "Bretagne", maille: "REG" as const };
const MORBIHAN = { code: "DEPT-56", nom: "Morbihan", maille: "DEPT" as const };
const FINISTERE = {
  code: "DEPT-29",
  nom: "Finistère",
  maille: "DEPT" as const,
};

const affectation = (
  surcharge: Partial<AffectationTerritoire> &
    Pick<AffectationTerritoire, "chantierId" | "territoireCode">,
): AffectationTerritoire => ({
  estApplicable: true,
  responsablesLocauxIds: [],
  coordinateursTerritoriauxIds: [],
  ...surcharge,
});

const URGENCES_EN_BRETAGNE: GetPersonnesResult = {
  chantiers: [{ ...URGENCES, directeursProjetIds: [DIRECTRICE_ID] }],
  territoires: [BRETAGNE, MORBIHAN, FINISTERE],
  affectations: [
    affectation({
      chantierId: "CH-005",
      territoireCode: "REG-53",
      responsablesLocauxIds: [RESPONSABLE_BRETAGNE_ID],
      coordinateursTerritoriauxIds: [COORDINATRICE_ID],
    }),
    affectation({
      chantierId: "CH-005",
      territoireCode: "DEPT-56",
      responsablesLocauxIds: [RESPONSABLE_MORBIHAN_ID],
    }),
    affectation({ chantierId: "CH-005", territoireCode: "DEPT-29" }),
  ],
};

const BRETAGNE_ET_SES_DEPARTEMENTS: Perimetre = {
  type: "REGION_ET_SES_DEPARTEMENTS",
  region_code: "REG-53",
};

const buildTool = ({
  result = URGENCES_EN_BRETAGNE,
  codesDuPerimetre = ["REG-53", "DEPT-56", "DEPT-29"],
  territoiresAccessibles = ["REG-53", "DEPT-56", "DEPT-29"],
  chantiersAccessibles = ["CH-005", "CH-019"],
}: {
  result?: GetPersonnesResult;
  codesDuPerimetre?: string[];
  territoiresAccessibles?: string[];
  chantiersAccessibles?: string[];
} = {}) => {
  const getPersonnesQuery = mock<GetPersonnesQuery>();
  getPersonnesQuery.execute.mockResolvedValue(result);
  const tool = createGetPersonnesTool({
    getPersonnesQuery,
    territoireResolver: mock<TerritoireResolver>({
      resoudre: async (perimetre: Perimetre) =>
        perimetre.type === "SELECTION"
          ? perimetre.territoire_codes
          : codesDuPerimetre,
    }),
    getTerritoiresIdentiteQuery: mock<GetTerritoiresIdentiteQuery>({
      execute: async () => [
        { code: "REG-53", nom: "Bretagne", maille: "REG", code_parent: null },
        {
          code: "DEPT-29",
          nom: "Finistère",
          maille: "DEPT",
          code_parent: "REG-53",
        },
      ],
    }),
  })({ territoiresAccessibles, chantiersAccessibles });

  const execute = (input: GetPersonnesInput) =>
    tool.execute!(input, {
      toolCallId: "appel-1",
      messages: [],
      context: {},
    }) as Promise<GetPersonnesOutput>;

  return { execute, getPersonnesQuery };
};

/** Un chantier suivi par deux responsables locaux dans chacun de `count` départements. */
const chantierSurDepartements = (count: number): GetPersonnesResult => {
  const departements = Array.from({ length: count }, (_, index) => ({
    code: `DEPT-${String(index + 1).padStart(2, "0")}`,
    nom: `Département ${index + 1}`,
    maille: "DEPT" as const,
  }));
  return {
    chantiers: [{ ...URGENCES, directeursProjetIds: [] }],
    territoires: departements,
    affectations: departements.map((departement, index) =>
      affectation({
        chantierId: "CH-005",
        territoireCode: departement.code,
        responsablesLocauxIds: [
          `1c4d2f3e-9b5e-4d7c-8f2a-${String(index * 2).padStart(12, "0")}`,
          `1c4d2f3e-9b5e-4d7c-8f2a-${String(index * 2 + 1).padStart(12, "0")}`,
        ],
      }),
    ),
  };
};

describe("get_personnes", () => {
  test("renvoie les responsables locaux d'un chantier territoire par territoire, par leur référence, et ce qui n'en a pas", async () => {
    // Given
    const { execute } = buildTool();

    // When
    const output = await execute({
      roles: ["responsables_locaux"],
      perimetre: BRETAGNE_ET_SES_DEPARTEMENTS,
      chantier_ids: ["CH-005"],
    });

    // Then
    expect(output).toEqual({
      lignes: [
        {
          role: "responsables_locaux",
          chantier: URGENCES,
          territoire: { code: "REG-53", nom: "Bretagne", maille: "REG" },
          personnes: [personReference(RESPONSABLE_BRETAGNE_ID)],
        },
        {
          role: "responsables_locaux",
          chantier: URGENCES,
          territoire: { code: "DEPT-56", nom: "Morbihan", maille: "DEPT" },
          personnes: [personReference(RESPONSABLE_MORBIHAN_ID)],
        },
      ],
      tableau: false,
      totaux: [
        {
          role: "responsables_locaux",
          personnes: 2,
          chantiers: 1,
          territoires: 2,
        },
      ],
      sans_personne: [
        {
          role: "responsables_locaux",
          chantier: URGENCES,
          territoire: { code: "DEPT-29", nom: "Finistère", maille: "DEPT" },
        },
      ],
    });
  });

  test("renvoie les directeurs de projet par chantier, sans territoire, et les coordinateurs par territoire, sans chantier", async () => {
    // Given
    const { execute } = buildTool();

    // When
    const output = await execute({
      roles: ["coordinateurs_territoriaux", "directeurs_projet"],
      perimetre: { type: "SELECTION", territoire_codes: ["REG-53"] },
      chantier_ids: ["CH-005"],
    });

    // Then
    expect(output.lignes).toEqual([
      {
        role: "directeurs_projet",
        chantier: URGENCES,
        personnes: [personReference(DIRECTRICE_ID)],
      },
      {
        role: "coordinateurs_territoriaux",
        territoire: { code: "REG-53", nom: "Bretagne", maille: "REG" },
        personnes: [personReference(COORDINATRICE_ID)],
      },
    ]);
  });

  test("cite une seule fois le coordinateur d'un territoire, que portent tous ses chantiers", async () => {
    // Given
    const { execute } = buildTool({
      result: {
        chantiers: [
          { ...URGENCES, directeursProjetIds: [] },
          { ...FIBRE, directeursProjetIds: [] },
        ],
        territoires: [BRETAGNE],
        affectations: ["CH-005", "CH-019"].map((chantierId) =>
          affectation({
            chantierId,
            territoireCode: "REG-53",
            coordinateursTerritoriauxIds: [COORDINATRICE_ID],
          }),
        ),
      },
    });

    // When
    const output = await execute({
      roles: ["coordinateurs_territoriaux"],
      perimetre: { type: "SELECTION", territoire_codes: ["REG-53"] },
    });

    // Then
    expect(output.lignes).toEqual([
      {
        role: "coordinateurs_territoriaux",
        territoire: { code: "REG-53", nom: "Bretagne", maille: "REG" },
        personnes: [personReference(COORDINATRICE_ID)],
      },
    ]);
  });

  test("sans chantier nommé, ne signale pas chaque chantier d'un territoire resté sans responsable local", async () => {
    // Given
    const { execute } = buildTool();

    // When
    const output = await execute({
      roles: ["responsables_locaux"],
      perimetre: BRETAGNE_ET_SES_DEPARTEMENTS,
    });

    // Then
    expect(output.sans_personne).toEqual([]);
  });

  test("signale un chantier sans directeur de projet", async () => {
    // Given
    const { execute } = buildTool({
      result: {
        chantiers: [{ ...FIBRE, directeursProjetIds: [] }],
        territoires: [BRETAGNE],
        affectations: [],
      },
    });

    // When
    const output = await execute({
      roles: ["directeurs_projet"],
      perimetre: { type: "SELECTION", territoire_codes: ["REG-53"] },
      chantier_ids: ["CH-019"],
    });

    // Then
    expect(output).toMatchObject({
      lignes: [],
      sans_personne: [{ role: "directeurs_projet", chantier: FIBRE }],
    });
  });

  test("ne lit que les territoires de l'utilisateur, et signale celui qu'il désigne hors de son périmètre", async () => {
    // Given
    const { execute, getPersonnesQuery } = buildTool({
      territoiresAccessibles: ["REG-53"],
    });

    // When
    const output = await execute({
      roles: ["responsables_locaux"],
      perimetre: { type: "SELECTION", territoire_codes: ["REG-53", "REG-52"] },
      chantier_ids: ["CH-005"],
    });

    // Then
    expect(getPersonnesQuery.execute).toHaveBeenCalledWith({
      chantierIds: ["CH-005"],
      territoireCodes: ["REG-53"],
    });
    expect(output.territoires_hors_acces).toEqual(["REG-52"]);
  });

  test("lit un ensemble de territoires comme ceux de l'utilisateur, sans signaler les autres", async () => {
    // Given
    const { execute, getPersonnesQuery } = buildTool({
      codesDuPerimetre: ["DEPT-29", "DEPT-56", "DEPT-75"],
      territoiresAccessibles: ["DEPT-29", "DEPT-56"],
    });

    // When
    const output = await execute({
      roles: ["responsables_locaux"],
      perimetre: { type: "HABILITATION_DEPARTEMENT" },
      chantier_ids: ["CH-005"],
    });

    // Then
    expect(getPersonnesQuery.execute).toHaveBeenCalledWith({
      chantierIds: ["CH-005"],
      territoireCodes: ["DEPT-29", "DEPT-56"],
    });
    expect(output.territoires_hors_acces).toBeUndefined();
  });

  test("refuse quand aucun des chantiers demandés n'est accessible, et signale ceux qui ne le sont pas", async () => {
    // Given
    const { execute, getPersonnesQuery } = buildTool({
      chantiersAccessibles: ["CH-005"],
    });

    // When
    const refuse = await execute({
      roles: ["directeurs_projet"],
      perimetre: { type: "SELECTION", territoire_codes: ["REG-53"] },
      chantier_ids: ["CH-019"],
    });
    const partiel = await execute({
      roles: ["directeurs_projet"],
      perimetre: { type: "SELECTION", territoire_codes: ["REG-53"] },
      chantier_ids: ["CH-005", "CH-019"],
    });

    // Then
    expect(refuse).toMatchObject({ lignes: [], acces_refuse: true });
    expect(partiel.chantiers_hors_acces).toEqual(["CH-019"]);
    expect(getPersonnesQuery.execute).toHaveBeenCalledTimes(1);
  });

  test("ne garde que la maille demandée : « les départements bretons » se lisent sans la région", async () => {
    // Given
    const { execute } = buildTool();

    // When
    const output = await execute({
      roles: ["responsables_locaux"],
      perimetre: BRETAGNE_ET_SES_DEPARTEMENTS,
      mailles: ["departement"],
      chantier_ids: ["CH-005"],
    });

    // Then
    expect(output.lignes).toEqual([
      {
        role: "responsables_locaux",
        chantier: URGENCES,
        territoire: { code: "DEPT-56", nom: "Morbihan", maille: "DEPT" },
        personnes: [personReference(RESPONSABLE_MORBIHAN_ID)],
      },
    ]);
  });

  test("sans périmètre, lit tous les territoires de l'utilisateur : celui des directeurs de projet n'a pas de sens", async () => {
    // Given
    const { execute, getPersonnesQuery } = buildTool({
      codesDuPerimetre: ["REG-53", "DEPT-56", "DEPT-75"],
      territoiresAccessibles: ["REG-53", "DEPT-56"],
    });

    // When
    const output = await execute({
      roles: ["directeurs_projet"],
      chantier_ids: ["CH-005"],
    });

    // Then
    expect(getPersonnesQuery.execute).toHaveBeenCalledWith({
      chantierIds: ["CH-005"],
      territoireCodes: ["REG-53", "DEPT-56"],
    });
    expect(output.lignes).toEqual([
      {
        role: "directeurs_projet",
        chantier: URGENCES,
        personnes: [personReference(DIRECTRICE_ID)],
      },
    ]);
  });

  test("sans chantier demandé, lit tous les chantiers de l'utilisateur", async () => {
    // Given
    const { execute, getPersonnesQuery } = buildTool();

    // When
    await execute({
      roles: ["responsables_locaux"],
      perimetre: { type: "SELECTION", territoire_codes: ["REG-53"] },
    });

    // Then
    expect(getPersonnesQuery.execute).toHaveBeenCalledWith({
      chantierIds: ["CH-005", "CH-019"],
      territoireCodes: ["REG-53"],
    });
  });
});

describe("« les responsables », sans dire lesquels", () => {
  test("fait choisir entre tous les rôles et les responsables locaux, sans lire les personnes", async () => {
    // Given
    const { execute, getPersonnesQuery } = buildTool();

    // When
    const output = await execute({
      roles: ["responsables"],
      chantier_ids: ["CH-005"],
      perimetre: { type: "SELECTION", territoire_codes: ["REG-53"] },
    });

    // Then
    expect(output.clarification).toEqual({
      question: "De quels responsables du CH-005 (Bretagne) parlez-vous ?",
      choices: [
        {
          label:
            "Tous les responsables du CH-005 (Bretagne) : directeurs de projet, responsables locaux et coordinateurs territoriaux",
          value:
            "Tous les responsables du CH-005 (Bretagne) : directeurs de projet, responsables locaux et coordinateurs territoriaux",
        },
        {
          label: "Les responsables locaux du CH-005 (Bretagne)",
          value: "Les responsables locaux du CH-005 (Bretagne)",
        },
      ],
    });
    expect(getPersonnesQuery.execute).not.toHaveBeenCalled();
  });

  test.each([
    {
      cas: "sans chantier ni territoire",
      input: { roles: ["responsables" as const] },
      question: "De quels responsables parlez-vous ?",
    },
    {
      cas: "une région et ses départements",
      input: {
        roles: ["responsables" as const],
        chantier_ids: ["CH-005"],
        perimetre: BRETAGNE_ET_SES_DEPARTEMENTS,
      },
      question:
        "De quels responsables du CH-005 (Bretagne et ses départements) parlez-vous ?",
    },
    {
      cas: "plusieurs chantiers sur tous les départements",
      input: {
        roles: ["responsables" as const],
        chantier_ids: ["CH-005", "CH-019"],
        perimetre: { type: "HABILITATION_DEPARTEMENT" as const },
      },
      question:
        "De quels responsables des CH-005, CH-019 (tous les départements) parlez-vous ?",
    },
  ])("reprend l'objet de la demande : $cas", async ({ input, question }) => {
    // Given
    const { execute } = buildTool();

    // When
    const output = await execute(input);

    // Then
    expect(output.clarification?.question).toBe(question);
  });

  test("ne rend au modèle que la demande de précision et sa consigne", async () => {
    // Given
    const { execute } = buildTool();
    const output = await execute({
      roles: ["responsables"],
      chantier_ids: ["CH-005"],
    });

    // When
    const lu = personnesVersModele({ output });

    // Then
    expect(lu).toEqual({
      type: "json",
      value: {
        precision_demandee: true,
        consigne: expect.stringContaining("Les choix sont affichés"),
      },
    });
  });

  test("un rôle nommé avec lui ne dispense pas du choix", async () => {
    // Given
    const { execute, getPersonnesQuery } = buildTool();

    // When
    const output = await execute({
      roles: ["responsables", "directeurs_projet"],
      chantier_ids: ["CH-005"],
    });

    // Then
    expect(output.clarification?.choices).toHaveLength(2);
    expect(getPersonnesQuery.execute).not.toHaveBeenCalled();
  });
});

describe("ce que le modèle écrit pour appeler get_personnes", () => {
  test("accepte un rôle seul écrit sans tableau, comme une liste de rôles", () => {
    // Given
    const perimetre = { type: "HABILITATION_TERRITOIRE" };

    // When
    const seul = getPersonnesInputSchema.parse({
      roles: "responsables_locaux",
      perimetre,
    });
    const plusieurs = getPersonnesInputSchema.parse({
      roles: ["directeurs_projet", "responsables_locaux"],
      perimetre,
    });

    // Then
    expect(seul.roles).toEqual(["responsables_locaux"]);
    expect(plusieurs.roles).toEqual([
      "directeurs_projet",
      "responsables_locaux",
    ]);
  });

  test("refuse un rôle inconnu et une liste vide", () => {
    expect(
      getPersonnesInputSchema.safeParse({
        roles: "prefets",
        perimetre: { type: "HABILITATION_TERRITOIRE" },
      }).success,
    ).toEqual(false);
    expect(
      getPersonnesInputSchema.safeParse({
        roles: [],
        perimetre: { type: "HABILITATION_TERRITOIRE" },
      }).success,
    ).toEqual(false);
  });
});

describe("ce que le modèle lit de get_personnes", () => {
  test("jusqu'à dix personnes, les lignes avec leurs références, le chantier au format « CH-XXX — Nom »", async () => {
    // Given
    const { execute } = buildTool();
    const output = await execute({
      roles: ["responsables_locaux"],
      perimetre: BRETAGNE_ET_SES_DEPARTEMENTS,
      chantier_ids: ["CH-005"],
    });

    // When
    const sortie = personnesVersModele({ output });

    // Then
    expect(sortie).toEqual({
      type: "json",
      value: {
        consigne: expect.stringContaining("ne le confirme pas"),
        lignes: [
          {
            role: "responsables_locaux",
            chantier: "CH-005 — Désengorger les urgences",
            territoire: "Bretagne",
            maille: "région",
            personnes: [personReference(RESPONSABLE_BRETAGNE_ID)],
          },
          {
            role: "responsables_locaux",
            chantier: "CH-005 — Désengorger les urgences",
            territoire: "Morbihan",
            maille: "département",
            personnes: [personReference(RESPONSABLE_MORBIHAN_ID)],
          },
        ],
        sans_personne: [
          {
            role: "responsables_locaux",
            chantier: "CH-005 — Désengorger les urgences",
            territoire: "Finistère",
            maille: "département",
          },
        ],
      },
    });
  });

  test("au-delà de dix personnes, les totaux et la consigne, sans aucune référence : l'interface affiche le tableau", async () => {
    // Given
    const { execute } = buildTool({ result: chantierSurDepartements(6) });
    const output = await execute({
      roles: ["responsables_locaux"],
      perimetre: { type: "HABILITATION_DEPARTEMENT" },
      chantier_ids: ["CH-005"],
    });

    // When
    const sortie = personnesVersModele({ output });

    // Then
    expect(output).toMatchObject({ tableau: true });
    expect(output.lignes).toHaveLength(6);
    expect(sortie.value).toEqual({
      tableau_affiche: true,
      consigne: expect.stringContaining("déjà affiché à l'utilisateur"),
      totaux: [
        {
          role: "responsables_locaux",
          personnes: 12,
          chantiers: 1,
          territoires: 6,
        },
      ],
      sans_personne: [],
    });
    expect(JSON.stringify(sortie)).not.toContain("@[personne:");
  });

  test("dit au modèle qu'un tableau de plus de 800 lignes est coupé", async () => {
    // Given
    const { execute } = buildTool({ result: chantierSurDepartements(801) });
    const output = await execute({
      roles: ["responsables_locaux"],
      perimetre: { type: "HABILITATION_DEPARTEMENT" },
      chantier_ids: ["CH-005"],
    });

    // When
    const sortie = personnesVersModele({ output });

    // Then
    expect(output.lignes).toHaveLength(800);
    expect(sortie.value).toMatchObject({
      lignes_affichees: 800,
      lignes_total: 801,
      consigne: expect.stringContaining("coupé à ses premières lignes"),
      totaux: [{ role: "responsables_locaux", personnes: 1602 }],
    });
  });
});
