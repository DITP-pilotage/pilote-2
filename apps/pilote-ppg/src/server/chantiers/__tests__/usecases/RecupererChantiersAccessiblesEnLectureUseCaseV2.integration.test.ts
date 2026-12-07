import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { getContainer } from "@/server/dependances";
import { ProfilEnum } from "@/shared/profil/ProfilEnum";
import { Habilitations } from "@/shared/utilisateur/habilitation/Habilitation.interface";
import { FiltreQueryParams } from "@/server/chantiers/app/contrats/FiltreQueryParams";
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
});
