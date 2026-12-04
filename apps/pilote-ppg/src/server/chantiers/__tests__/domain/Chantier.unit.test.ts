import { Chantier } from "@/server/chantiers/domain/Chantier";
import { DerniereEvolution } from "@/shared/chantier/Chantier.interface";
import {
  ChantierRapportDetailleContrat,
  ListeTerritoiresDonnéeRapportDetailleContrat,
} from "@/server/chantiers/app/contrats/ChantierRapportDetailleContratV2";
import {
  TYPES_ALERTE_CHANTIER,
  TypeAlerteChantier,
} from "@/server/chantiers/app/contrats/TypeAlerteChantier";

type DonneesTerritoire = ListeTerritoiresDonnéeRapportDetailleContrat[string];

const TERRITOIRE_CODE = "DEPT-87";

const DERNIERE_EVOLUTION_VIDE: DerniereEvolution = {
  jalon: 2026,
  tendance: null,
  tauxAvancement: null,
  dateTauxAvancement: null,
  tauxAvancementPrecedent: null,
  dateTauxAvancementPrecedent: null,
};

const buildChantier = ({
  id,
  cibleAttendu = false,
  aUnTauxAvancementDepartemental = true,
  territoire = {},
}: {
  id: string;
  cibleAttendu?: boolean;
  aUnTauxAvancementDepartemental?: boolean;
  territoire?: Partial<DonneesTerritoire>;
}): ChantierRapportDetailleContrat => ({
  id,
  nom: `Chantier ${id}`,
  statut: "PUBLIE",
  cibleAttendu,
  mailles: {
    nationale: {},
    regionale: {},
    departementale: {
      [TERRITOIRE_CODE]: {
        estApplicable: true,
        ecart: { annuel: null, jalonParDefaut: null },
        tendance: null,
        dateDeMàjDonnéesQualitatives: null,
        dateDeMàjDonnéesQuantitatives: null,
        dateTauxAvancementAnnuel: null,
        avancement: { annuel: null, jalonParDefaut: null },
        responsableLocal: [],
        coordinateurTerritorial: [],
        météo: "SOLEIL",
        aUnePropositionsValeurAvancement: false,
        derniereEvolution: DERNIERE_EVOLUTION_VIDE,
        ...territoire,
      },
    },
  },
  périmètreIds: [],
  estTerritorialisé: true,
  estBaromètre: false,
  axe: "Axe",
  ppg: "PPG",
  tauxAvancementDonnéeTerritorialisée: {
    departementale: true,
    regionale: true,
  },
  météoDonnéeTerritorialisée: { departementale: true, regionale: true },
  responsables: {
    porteur: null,
    coporteurs: [],
    directeursAdminCentrale: [],
    directeursProjet: [],
  },
  dateDeMàjDonnéesQuantitatives: null,
  dateDeMàjDonnéesQualitatives: null,
  dateTauxAvancementAnnuel: null,
  ecart: null,
  ecartJalonParDefaut: null,
  tendance: null,
  météo: "SOLEIL",
  avancement: null,
  avancementJalonParDefaut: null,
  responsableLocalTerritoireSélectionné: [],
  coordinateurTerritorialTerritoireSélectionné: [],
  aUnePropositionsValeurAvancement: false,
  maillesApplicables: ["departementale"],
  derniereEvolution: DERNIERE_EVOLUTION_VIDE,
  aUnTauxAvancementDepartemental,
});

const buildChantiersUneAlerteChacun = () => [
  buildChantier({
    id: "CH-ECART",
    territoire: { ecart: { annuel: null, jalonParDefaut: -15 } },
  }),
  buildChantier({ id: "CH-BAISSE", territoire: { tendance: "BAISSE" } }),
  buildChantier({ id: "CH-NON-CALCULE", cibleAttendu: true }),
  buildChantier({
    id: "CH-SANS-DEPT",
    cibleAttendu: true,
    aUnTauxAvancementDepartemental: false,
    territoire: {
      avancement: { annuel: null, jalonParDefaut: 50 },
    },
  }),
  buildChantier({ id: "CH-METEO", territoire: { météo: "NON_RENSEIGNEE" } }),
  buildChantier({
    id: "CH-PVA",
    territoire: { aUnePropositionsValeurAvancement: true },
  }),
  buildChantier({ id: "CH-OK" }),
];

const aucuneAlerte: Record<TypeAlerteChantier, boolean> = {
  estEnAlerteÉcart: false,
  estEnAlerteBaisse: false,
  estEnAlerteTauxAvancementNonCalculé: false,
  estEnAlerteAbscenceTauxAvancementDepartemental: false,
  estEnAlerteMétéoNonRenseignée: false,
  estEnAlertePossedePropositionsValeurAvancement: false,
};

describe("Chantier.filterByAlertes", () => {
  it("retient sur « taux non calculé » le chantier sans taux au jalon par défaut, même avec un taux annuel", () => {
    // Given
    const chantiers = [
      buildChantier({
        id: "CH-SANS-JALON",
        cibleAttendu: true,
        territoire: {
          avancement: { annuel: 40, jalonParDefaut: null },
        },
      }),
      buildChantier({
        id: "CH-AVEC-JALON",
        cibleAttendu: true,
        territoire: {
          avancement: { annuel: null, jalonParDefaut: 30 },
        },
      }),
    ];

    // When
    const result = Chantier.filterByAlertes(
      chantiers,
      { ...aucuneAlerte, estEnAlerteTauxAvancementNonCalculé: true },
      "departementale",
      TERRITOIRE_CODE,
    );

    // Then
    expect(result.map((chantier) => chantier.id)).toEqual(["CH-SANS-JALON"]);
  });

  it("pour chaque alerte, retient le chantier que compte le compteur", () => {
    // Given
    const chantiers = buildChantiersUneAlerteChacun();

    // When
    const idsParAlerte = Object.fromEntries(
      TYPES_ALERTE_CHANTIER.map((typeAlerte) => [
        typeAlerte,
        Chantier.filterByAlertes(
          chantiers,
          { ...aucuneAlerte, [typeAlerte]: true },
          "departementale",
          TERRITOIRE_CODE,
        ).map((chantier) => chantier.id),
      ]),
    );
    const { filtresComptesCalculés } =
      Chantier.recupererStatistiqueListeChantier(
        chantiers,
        "departementale",
        TERRITOIRE_CODE,
      );

    // Then
    expect(idsParAlerte).toEqual({
      estEnAlerteÉcart: ["CH-ECART"],
      estEnAlerteBaisse: ["CH-BAISSE"],
      estEnAlerteTauxAvancementNonCalculé: ["CH-NON-CALCULE"],
      estEnAlerteAbscenceTauxAvancementDepartemental: ["CH-SANS-DEPT"],
      estEnAlerteMétéoNonRenseignée: ["CH-METEO"],
      estEnAlertePossedePropositionsValeurAvancement: ["CH-PVA"],
    });
    expect(filtresComptesCalculés).toEqual({
      estEnAlerteÉcart: 1,
      estEnAlerteBaisse: 1,
      estEnAlerteTauxAvancementNonCalculé: 1,
      estEnAlerteAbscenceTauxAvancementDepartemental: 1,
      estEnAlerteMétéoNonRenseignée: 1,
      estEnAlertePossedePropositionsValeurAvancement: 1,
    });
  });

  it("avec plusieurs alertes, retient les chantiers en alerte pour au moins l'une d'elles", () => {
    // Given
    const chantiers = buildChantiersUneAlerteChacun();

    // When
    const result = Chantier.filterByAlertes(
      chantiers,
      { ...aucuneAlerte, estEnAlerteÉcart: true, estEnAlerteBaisse: true },
      "departementale",
      TERRITOIRE_CODE,
    );

    // Then
    expect(result.map((chantier) => chantier.id)).toEqual([
      "CH-ECART",
      "CH-BAISSE",
    ]);
  });

  it("sans alerte sélectionnée, rend tous les chantiers", () => {
    // Given
    const chantiers = buildChantiersUneAlerteChacun();

    // When
    const result = Chantier.filterByAlertes(
      chantiers,
      aucuneAlerte,
      "departementale",
      TERRITOIRE_CODE,
    );

    // Then
    expect(result).toEqual(chantiers);
  });

  it("sans alerte sélectionnée, ignore les autres paramètres de la page", () => {
    // Given
    const chantiers = buildChantiersUneAlerteChacun();
    const filtresAvecAutresParametres = {
      ...aucuneAlerte,
      maille: "departementale",
      page: 2,
    };

    // When
    const result = Chantier.filterByAlertes(
      chantiers,
      filtresAvecAutresParametres,
      "departementale",
      TERRITOIRE_CODE,
    );

    // Then
    expect(result).toEqual(chantiers);
  });
});
