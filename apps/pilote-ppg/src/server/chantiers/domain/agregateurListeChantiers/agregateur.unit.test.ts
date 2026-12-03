import {
  AgregateurListeChantiersParTerritoire,
  ChantierPourAgregation,
} from "./agregateur";

function creerChantier(
  maillesTerritoires: Partial<ChantierPourAgregation["mailles"]>,
): ChantierPourAgregation {
  return {
    mailles: {
      nationale: {},
      departementale: {},
      regionale: {},
      ...maillesTerritoires,
    },
  };
}

describe("AgregateurListeChantiersParTerritoire", () => {
  describe("Par territoire", () => {
    describe("Avec 1 chantier applicable sur DEPT-01", () => {
      it("Retourne les stats correspondant à ce chantier", () => {
        //GIVEN
        const chantiers = [
          creerChantier({
            departementale: {
              "DEPT-01": {
                estApplicable: true,
                avancement: { annuel: 70 },
                dateTauxAvancementAnnuel: null,
              },
            },
          }),
        ];
        //WHEN
        const agregat = new AgregateurListeChantiersParTerritoire(
          chantiers,
        ).agreger();
        //THEN
        expect(
          agregat.departementale.territoires["DEPT-01"].repartition,
        ).toStrictEqual({
          avancements: {
            annuel: { moyenne: 70 },
          },
        });
      });
    });

    describe("Avec 2 chantiers applicables sur DEPT-01", () => {
      it("Calcule la moyenne annuelle", () => {
        //GIVEN
        const chantiers = [
          creerChantier({
            departementale: {
              "DEPT-01": {
                estApplicable: true,
                avancement: { annuel: 50 },
                dateTauxAvancementAnnuel: null,
              },
            },
          }),
          creerChantier({
            departementale: {
              "DEPT-01": {
                estApplicable: true,
                avancement: { annuel: 70 },
                dateTauxAvancementAnnuel: null,
              },
            },
          }),
        ];
        //WHEN
        const agregat = new AgregateurListeChantiersParTerritoire(
          chantiers,
        ).agreger();
        //THEN
        expect(
          agregat.departementale.territoires["DEPT-01"].repartition,
        ).toStrictEqual({
          avancements: {
            annuel: { moyenne: 60 },
          },
        });
      });
    });

    describe("Avec estApplicable false", () => {
      it("Exclut le chantier des statistiques", () => {
        //GIVEN
        const chantiers = [
          creerChantier({
            departementale: {
              "DEPT-01": {
                estApplicable: false,
                avancement: { annuel: 70 },
                dateTauxAvancementAnnuel: null,
              },
            },
          }),
        ];
        //WHEN
        const agregat = new AgregateurListeChantiersParTerritoire(
          chantiers,
        ).agreger();
        //THEN
        expect(
          agregat.departementale.territoires["DEPT-01"].repartition,
        ).toStrictEqual({
          avancements: {
            annuel: { moyenne: null },
          },
        });
      });
    });

    describe("Avec estApplicable null", () => {
      it("Exclut le chantier des statistiques", () => {
        //GIVEN
        const chantiers = [
          creerChantier({
            departementale: {
              "DEPT-01": {
                estApplicable: null,
                avancement: { annuel: 70 },
                dateTauxAvancementAnnuel: null,
              },
            },
          }),
        ];
        //WHEN
        const agregat = new AgregateurListeChantiersParTerritoire(
          chantiers,
        ).agreger();
        //THEN
        expect(
          agregat.departementale.territoires["DEPT-01"].repartition,
        ).toStrictEqual({
          avancements: {
            annuel: { moyenne: null },
          },
        });
      });
    });

    describe("Avec un chantier applicable mais avancements null", () => {
      it("Retourne toutes les stats à null", () => {
        //GIVEN
        const chantiers = [
          creerChantier({
            departementale: {
              "DEPT-01": {
                estApplicable: true,
                avancement: { annuel: null },
                dateTauxAvancementAnnuel: null,
              },
            },
          }),
        ];
        //WHEN
        const agregat = new AgregateurListeChantiersParTerritoire(
          chantiers,
        ).agreger();
        //THEN
        expect(
          agregat.departementale.territoires["DEPT-01"].repartition,
        ).toStrictEqual({
          avancements: {
            annuel: { moyenne: null },
          },
        });
      });
    });

    describe("Avec 2 chantiers applicables sur NAT-FR", () => {
      it("Calcule la moyenne annuelle du territoire national", () => {
        //GIVEN
        const chantiers = [
          creerChantier({
            nationale: {
              "NAT-FR": {
                estApplicable: true,
                avancement: { annuel: 50 },
                dateTauxAvancementAnnuel: null,
              },
            },
          }),
          creerChantier({
            nationale: {
              "NAT-FR": {
                estApplicable: true,
                avancement: { annuel: 70 },
                dateTauxAvancementAnnuel: null,
              },
            },
          }),
        ];
        //WHEN
        const agregat = new AgregateurListeChantiersParTerritoire(
          chantiers,
        ).agreger();
        //THEN
        expect(
          agregat.nationale.territoires["NAT-FR"].repartition,
        ).toStrictEqual({
          avancements: {
            annuel: { moyenne: 60 },
          },
        });
      });
    });
  });

  describe("Par maille", () => {
    describe("Avec chantiers applicables sur DEPT-01 et DEPT-02", () => {
      it("Agrège les valeurs de tous les territoires au niveau maille", () => {
        //GIVEN
        const chantiers = [
          creerChantier({
            departementale: {
              "DEPT-01": {
                estApplicable: true,
                avancement: { annuel: 50 },
                dateTauxAvancementAnnuel: null,
              },
              "DEPT-02": {
                estApplicable: true,
                avancement: { annuel: 80 },
                dateTauxAvancementAnnuel: null,
              },
            },
          }),
          creerChantier({
            departementale: {
              "DEPT-01": {
                estApplicable: true,
                avancement: { annuel: 70 },
                dateTauxAvancementAnnuel: null,
              },
            },
          }),
        ];
        //WHEN
        const agregat = new AgregateurListeChantiersParTerritoire(
          chantiers,
        ).agreger();
        //THEN
        // annuel values: [50, 70, 80] → moyenne=200/3
        expect(agregat.departementale.repartition).toStrictEqual({
          avancements: {
            annuel: { moyenne: (50 + 70 + 80) / 3 },
          },
        });
      });
    });
  });

  describe("Cas limite : liste de chantiers vide", () => {
    it("Retourne toutes les stats à null", () => {
      //GIVEN
      const chantiers: ChantierPourAgregation[] = [];
      //WHEN
      const agrégat = new AgregateurListeChantiersParTerritoire(
        chantiers,
      ).agreger();
      //THEN
      expect(agrégat.nationale.territoires["NAT-FR"].repartition).toStrictEqual(
        {
          avancements: {
            annuel: { moyenne: null },
          },
        },
      );
      expect(agrégat.nationale.repartition).toStrictEqual({
        avancements: {
          annuel: { moyenne: null },
        },
      });
    });
  });
});
