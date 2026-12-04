import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { getContainer } from "@/server/dependances";
import { ProfilEnum } from "@/shared/profil/ProfilEnum";
import { Habilitations } from "@/shared/utilisateur/habilitation/Habilitation.interface";
import { FiltreQueryParams } from "@/server/chantiers/app/contrats/FiltreQueryParams";
import { Chantier } from "@/server/chantiers/domain/Chantier";
import {
  TYPES_ALERTE_CHANTIER,
  TypeAlerteChantier,
} from "@/server/chantiers/app/contrats/TypeAlerteChantier";
import { ChantierTendance } from "@/shared/chantier/Chantier.interface";
import { Maille } from "@prisma/client";

const JALON_SELECTIONNE = 2025;
const JALON_PAR_DEFAUT = 2026;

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

const semerChantier = async (
  id: string,
  tendances: Partial<Record<number, ChantierTendance>>,
) => {
  await fixtures.chantierIdentite({
    id,
    ministeres: ["1009"],
    est_territorialise: true,
    mailles_applicables: ["NAT", "REG", "DEPT"],
  });
  await fixtures.chantierTerritoire({
    id,
    territoire_code: "DEPT-87",
    maille: "DEPT",
    zone_id: "D87",
    code_insee: "87",
    est_applicable: true,
  });
  for (const [jalon, tendance] of Object.entries(tendances)) {
    await fixtures.chantierTerritoireJalon({
      id,
      territoire_code: "DEPT-87",
      maille: "DEPT",
      zone_id: "D87",
      code_insee: "87",
      jalon: Number(jalon),
      taux_avancement: 40,
      tendance,
    });
  }
};

const semerChantierNationalAvecDeuxTendances = async (id: string) => {
  await fixtures.chantierIdentite({
    id,
    ministeres: ["1009"],
    est_territorialise: true,
  });
  await fixtures.chantierTerritoire({
    id,
    territoire_code: "NAT-FR",
    maille: "NAT",
    zone_id: "FRANCE",
    code_insee: "FR",
    est_applicable: true,
  });
  await fixtures.chantierTerritoireJalon({
    id,
    territoire_code: "NAT-FR",
    maille: "NAT",
    zone_id: "FRANCE",
    code_insee: "FR",
    jalon: JALON_SELECTIONNE,
    taux_avancement: 30,
    tendance: "BAISSE",
  });
  await fixtures.chantierTerritoireJalon({
    id,
    territoire_code: "NAT-FR",
    maille: "NAT",
    zone_id: "FRANCE",
    code_insee: "FR",
    jalon: JALON_PAR_DEFAUT,
    taux_avancement: 51,
    date_taux_avancement: new Date("2026-07-01"),
    tendance: "HAUSSE",
    taux_avancement_precedent: 45,
    date_taux_avancement_precedent: new Date("2025-12-01"),
  });
};

const habilitationVide = { chantiers: [], territoires: [], périmètres: [] };

const habilitations = (chantierIds: string[]): Habilitations => ({
  lecture: {
    chantiers: chantierIds,
    territoires: ["NAT-FR", "DEPT-87"],
    périmètres: [],
  },
  saisieCommentaire: habilitationVide,
  saisieIndicateur: habilitationVide,
  responsabilite: habilitationVide,
  gestionUtilisateur: habilitationVide,
});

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
  chantierIds: string[],
  territoireCode = "DEPT-87",
  mailleChantier: "nationale" | "departementale" = "departementale",
) =>
  getContainer("chantiers")
    .resolve("recupererChantiersAccessiblesEnLectureUseCaseV2")
    .run(
      habilitations(chantierIds),
      ProfilEnum.DITP_ADMIN,
      territoireCode,
      mailleChantier,
      [],
      new Map(),
      filtres,
      { id: "avancement", desc: false },
      JALON_SELECTIONNE,
      JALON_PAR_DEFAUT,
    );

const filtreBaisse = Object.fromEntries(
  TYPES_ALERTE_CHANTIER.map((typeAlerte) => [
    typeAlerte,
    typeAlerte === "estEnAlerteBaisse",
  ]),
) as Record<TypeAlerteChantier, boolean>;

describe("RecupererChantiersAccessiblesEnLectureUseCaseV2", () => {
  it(
    "ne liste à une maille territoriale que les chantiers pour qui elle est applicable",
    createIntegrationTest(async () => {
      // Given
      await semerChantierAvecMailles("CH-DEPT", true, ["NAT", "REG", "DEPT"]);
      await semerChantierAvecMailles("CH-REG", true, ["NAT", "REG"]);
      await semerChantierAvecMailles("CH-NAT", false, ["NAT"]);
      const ids = ["CH-DEPT", "CH-REG", "CH-NAT"];

      // When
      const listeDepartementale = await run(ids);
      const listeNationale = await run(ids, "NAT-FR", "nationale");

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

  it(
    "filtre les chantiers en baisse sur le jalon par défaut",
    createIntegrationTest(async () => {
      // Given
      await semerChantier("CH-A", {
        [JALON_PAR_DEFAUT]: "BAISSE",
        [JALON_SELECTIONNE]: "HAUSSE",
      });
      await semerChantier("CH-B", {
        [JALON_PAR_DEFAUT]: "HAUSSE",
        [JALON_SELECTIONNE]: "BAISSE",
      });

      // When
      const chantiers = await run(["CH-A", "CH-B"]);
      const result = Chantier.filterByAlertes(
        chantiers,
        filtreBaisse,
        "departementale",
        "DEPT-87",
      );

      // Then
      expect(result.map((chantier) => chantier.id)).toEqual(["CH-A"]);
    }),
  );

  it(
    "renvoie une dernière évolution vide sans ligne pour le jalon par défaut",
    createIntegrationTest(async () => {
      // Given
      await semerChantier("CH-A", { [JALON_SELECTIONNE]: "BAISSE" });

      // When
      const result = await run(["CH-A"]);

      // Then
      expect(
        result.map((chantier) => ({
          tendance: chantier.tendance,
          derniereEvolution: chantier.derniereEvolution,
        })),
      ).toEqual([
        {
          tendance: null,
          derniereEvolution: {
            jalon: JALON_PAR_DEFAUT,
            tendance: null,
            tauxAvancement: null,
            dateTauxAvancement: null,
            tauxAvancementPrecedent: null,
            dateTauxAvancementPrecedent: null,
          },
        },
      ]);
    }),
  );

  it(
    "lit la tendance et la dernière évolution sur le jalon par défaut en NAT-FR",
    createIntegrationTest(async () => {
      // Given
      await semerChantierNationalAvecDeuxTendances("CH-A");

      // When
      const result = await run(["CH-A"], "NAT-FR", "nationale");

      // Then
      expect(
        result.map((chantier) => ({
          tendance: chantier.tendance,
          derniereEvolution: chantier.derniereEvolution,
        })),
      ).toEqual([
        {
          tendance: "HAUSSE",
          derniereEvolution: {
            jalon: JALON_PAR_DEFAUT,
            tendance: "HAUSSE",
            tauxAvancement: 51,
            dateTauxAvancement: "2026-07-01T00:00:00.000Z",
            tauxAvancementPrecedent: 45,
            dateTauxAvancementPrecedent: "2025-12-01T00:00:00.000Z",
          },
        },
      ]);
    }),
  );
});
