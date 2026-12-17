import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { Maille } from "@prisma/client";
import { getContainer } from "@/server/dependances";
import { ProfilEnum } from "@/shared/profil/ProfilEnum";
import { ProfilCode } from "@/shared/utilisateur/Utilisateur.interface";
import { Habilitations } from "@/shared/utilisateur/habilitation/Habilitation.interface";
import {
  FiltreQueryParams,
  SortingParams,
} from "@/server/chantiers/app/contrats/FiltreQueryParams";

const JALON_SELECTIONNE = 2025;
const JALON_PAR_DEFAUT = 2026;

const CHANTIERS = [
  {
    id: "CH-TRI-A",
    tauxJalonParDefaut: 90,
    tauxJalonSelectionne: 50,
  },
  {
    id: "CH-TRI-B",
    tauxJalonParDefaut: 10,
    tauxJalonSelectionne: 20,
  },
  {
    id: "CH-TRI-C",
    tauxJalonParDefaut: 50,
    tauxJalonSelectionne: 80,
  },
  {
    id: "CH-TRI-D",
    tauxJalonParDefaut: 5,
    tauxJalonSelectionne: null,
  },
];

const semerChantiers = async () => {
  for (const chantier of CHANTIERS) {
    await fixtures.chantierIdentite({
      id: chantier.id,
      ministeres: ["1009"],
      est_territorialise: true,
      mailles_applicables: ["NAT", "REG", "DEPT"],
    });
    // Le presenter exige une ligne nationale pour chaque chantier
    await fixtures.chantierTerritoire({
      id: chantier.id,
      territoire_code: "NAT-FR",
      maille: "NAT",
      zone_id: "FRANCE",
      code_insee: "FR",
      est_applicable: true,
    });
    await fixtures.chantierTerritoire({
      id: chantier.id,
      territoire_code: "DEPT-87",
      maille: "DEPT",
      zone_id: "D87",
      code_insee: "87",
      est_applicable: true,
    });
    await fixtures.chantierTerritoireJalon({
      id: chantier.id,
      territoire_code: "DEPT-87",
      maille: "DEPT",
      zone_id: "D87",
      code_insee: "87",
      jalon: JALON_PAR_DEFAUT,
      taux_avancement: chantier.tauxJalonParDefaut,
    });
    await fixtures.chantierTerritoireJalon({
      id: chantier.id,
      territoire_code: "DEPT-87",
      maille: "DEPT",
      zone_id: "D87",
      code_insee: "87",
      jalon: JALON_SELECTIONNE,
      taux_avancement: chantier.tauxJalonSelectionne,
    });
  }
};

const CHANTIERS_PAR_MAILLES = ["CH-DEPT", "CH-REG", "CH-NAT"];

const semerChantierAvecMailles = async (
  id: string,
  estTerritorialise: boolean,
  maillesApplicables: Maille[],
) => {
  await fixtures.chantierIdentite({
    id,
    ministeres: ["1009"],
    est_territorialise: estTerritorialise,
    mailles_applicables: maillesApplicables,
  });
  for (const territoire of [
    { code: "NAT-FR", maille: "NAT", zoneId: "FRANCE", codeInsee: "FR" },
    { code: "DEPT-87", maille: "DEPT", zoneId: "D87", codeInsee: "87" },
  ] as const) {
    await fixtures.chantierTerritoire({
      id,
      territoire_code: territoire.code,
      maille: territoire.maille,
      zone_id: territoire.zoneId,
      code_insee: territoire.codeInsee,
      est_applicable: true,
    });
  }
};

const habilitationVide = { chantiers: [], territoires: [], périmètres: [] };

const habilitations: Habilitations = {
  lecture: {
    chantiers: [
      ...CHANTIERS.map((chantier) => chantier.id),
      ...CHANTIERS_PAR_MAILLES,
    ],
    territoires: ["NAT-FR", "DEPT-87"],
    périmètres: [],
  },
  saisieCommentaire: habilitationVide,
  saisieIndicateur: habilitationVide,
  responsabilite: habilitationVide,
  gestionUtilisateur: habilitationVide,
};

const filtres: FiltreQueryParams = {
  perimetres: [],
  axes: [],
  statut: [],
  meteos: [],
  territorialisation: [],
  estBarometre: false,
  valeurDeLaRecherche: "",
};

const run = (
  sorting: SortingParams,
  territoireCode = "DEPT-87",
  mailleChantier: "nationale" | "departementale" = "departementale",
  profil: ProfilCode = ProfilEnum.DITP_ADMIN,
) =>
  getContainer("chantiers")
    .resolve("recupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2")
    .run(
      habilitations,
      profil,
      territoireCode,
      mailleChantier,
      [],
      new Map(),
      filtres,
      sorting,
      JALON_SELECTIONNE,
      JALON_PAR_DEFAUT,
    );

const semerChantierAvecDeuxTendances = async () => {
  await fixtures.chantierIdentite({
    id: "CH-TRI-A",
    ministeres: ["1009"],
    est_territorialise: true,
    mailles_applicables: ["NAT", "REG", "DEPT"],
  });
  for (const territoire of [
    { code: "NAT-FR", maille: "NAT", zoneId: "FRANCE", codeInsee: "FR" },
    { code: "DEPT-87", maille: "DEPT", zoneId: "D87", codeInsee: "87" },
  ] as const) {
    await fixtures.chantierTerritoire({
      id: "CH-TRI-A",
      territoire_code: territoire.code,
      maille: territoire.maille,
      zone_id: territoire.zoneId,
      code_insee: territoire.codeInsee,
      est_applicable: true,
    });
    await fixtures.chantierTerritoireJalon({
      id: "CH-TRI-A",
      territoire_code: territoire.code,
      maille: territoire.maille,
      zone_id: territoire.zoneId,
      code_insee: territoire.codeInsee,
      jalon: JALON_SELECTIONNE,
      taux_avancement: 30,
      tendance: "BAISSE",
    });
    await fixtures.chantierTerritoireJalon({
      id: "CH-TRI-A",
      territoire_code: territoire.code,
      maille: territoire.maille,
      zone_id: territoire.zoneId,
      code_insee: territoire.codeInsee,
      jalon: JALON_PAR_DEFAUT,
      taux_avancement: 51,
      date_taux_avancement: new Date("2026-07-01"),
      tendance: "HAUSSE",
      taux_avancement_precedent: 45,
      date_taux_avancement_precedent: new Date("2025-12-01"),
    });
  }
};

const DERNIERE_EVOLUTION_JALON_PAR_DEFAUT = {
  jalon: JALON_PAR_DEFAUT,
  tendance: "HAUSSE",
  tauxAvancement: 51,
  dateTauxAvancement: "2026-07-01T00:00:00.000Z",
  tauxAvancementPrecedent: 45,
  dateTauxAvancementPrecedent: "2025-12-01T00:00:00.000Z",
};

describe("RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2", () => {
  it(
    "ne liste à une maille territoriale que les chantiers pour qui elle est applicable",
    createIntegrationTest(async () => {
      // Given
      await semerChantierAvecMailles("CH-DEPT", true, ["NAT", "REG", "DEPT"]);
      await semerChantierAvecMailles("CH-REG", true, ["NAT", "REG"]);
      await semerChantierAvecMailles("CH-NAT", false, ["NAT"]);

      // When
      const listeDepartementale = await run({ id: "avancement", desc: false });
      const listeNationale = await run(
        { id: "avancement", desc: false },
        "NAT-FR",
        "nationale",
      );

      // Then
      expect(listeDepartementale.map((chantier) => chantier.id)).toEqual([
        "CH-DEPT",
      ]);
      expect(listeNationale.map((chantier) => chantier.id).sort()).toEqual([
        "CH-DEPT",
        "CH-NAT",
        "CH-REG",
      ]);
    }),
  );

  describe("tri par avancement", () => {
    it(
      "trie sur le taux du jalon sélectionné, sans taux en dernier",
      createIntegrationTest(async () => {
        // Given
        await semerChantiers();

        // When
        const result = await run({ id: "avancement", desc: false });

        // Then
        expect(result.map((chantier) => chantier.id)).toEqual([
          "CH-TRI-B",
          "CH-TRI-A",
          "CH-TRI-C",
          "CH-TRI-D",
        ]);
      }),
    );

    it(
      "trie par taux décroissant du jalon sélectionné, sans taux toujours en dernier",
      createIntegrationTest(async () => {
        // Given
        await semerChantiers();

        // When
        const result = await run({ id: "avancement", desc: true });

        // Then
        expect(result.map((chantier) => chantier.id)).toEqual([
          "CH-TRI-C",
          "CH-TRI-A",
          "CH-TRI-B",
          "CH-TRI-D",
        ]);
      }),
    );
  });

  describe("dernière évolution", () => {
    it(
      "lit la tendance et la dernière évolution sur le jalon par défaut",
      createIntegrationTest(async () => {
        // Given
        await semerChantierAvecDeuxTendances();

        // When
        const result = await run({ id: "avancement", desc: false });

        // Then
        expect(
          result.map((chantier) => ({
            tendance: chantier.tendance,
            derniereEvolution: chantier.derniereEvolution,
          })),
        ).toEqual([
          {
            tendance: "HAUSSE",
            derniereEvolution: DERNIERE_EVOLUTION_JALON_PAR_DEFAUT,
          },
        ]);
      }),
    );

    it(
      "lit la tendance et la dernière évolution sur le jalon par défaut en NAT-FR",
      createIntegrationTest(async () => {
        // Given
        await semerChantierAvecDeuxTendances();

        // When
        const result = await run(
          { id: "avancement", desc: false },
          "NAT-FR",
          "nationale",
        );

        // Then
        expect(
          result.map((chantier) => ({
            tendance: chantier.tendance,
            derniereEvolution: chantier.derniereEvolution,
          })),
        ).toEqual([
          {
            tendance: "HAUSSE",
            derniereEvolution: DERNIERE_EVOLUTION_JALON_PAR_DEFAUT,
          },
        ]);
      }),
    );

    it(
      "masque les taux nationaux de la dernière évolution à un profil DROM et garde la tendance",
      createIntegrationTest(async () => {
        // Given
        await semerChantierAvecDeuxTendances();

        // When
        const result = await run(
          { id: "avancement", desc: false },
          "DEPT-87",
          "departementale",
          ProfilEnum.DROM,
        );

        // Then
        expect(
          result.map(
            (chantier) =>
              chantier.mailles.nationale["NAT-FR"].derniereEvolution,
          ),
        ).toEqual([
          {
            jalon: JALON_PAR_DEFAUT,
            tendance: "HAUSSE",
            tauxAvancement: null,
            dateTauxAvancement: null,
            tauxAvancementPrecedent: null,
            dateTauxAvancementPrecedent: null,
          },
        ]);
      }),
    );
  });
});
