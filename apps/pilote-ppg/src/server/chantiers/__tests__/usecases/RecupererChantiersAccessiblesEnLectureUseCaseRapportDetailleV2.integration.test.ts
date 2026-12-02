import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { getContainer } from "@/server/dependances";
import { ProfilEnum } from "@/shared/profil/ProfilEnum";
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
    tauxMandat: 10,
    tauxJalonParDefaut: 90,
    tauxJalonSelectionne: 50,
  },
  {
    id: "CH-TRI-B",
    tauxMandat: 90,
    tauxJalonParDefaut: 10,
    tauxJalonSelectionne: 20,
  },
  {
    id: "CH-TRI-C",
    tauxMandat: 50,
    tauxJalonParDefaut: 50,
    tauxJalonSelectionne: 80,
  },
  {
    id: "CH-TRI-D",
    tauxMandat: 5,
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
      taux_avancement_mandat: chantier.tauxMandat,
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

const habilitationVide = { chantiers: [], territoires: [], périmètres: [] };

const habilitations: Habilitations = {
  lecture: {
    chantiers: CHANTIERS.map((chantier) => chantier.id),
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

const run = (sorting: SortingParams) =>
  getContainer("chantiers")
    .resolve("recupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2")
    .run(
      habilitations,
      ProfilEnum.DITP_ADMIN,
      "DEPT-87",
      "departementale",
      [],
      new Map(),
      filtres,
      sorting,
      JALON_SELECTIONNE,
      JALON_PAR_DEFAUT,
    );

describe("RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2", () => {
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
});
