import { Prisma } from "@prisma/client";
import { ExportCsvDesHistoriquesIndicateursUseCase } from "@/server/chantiers/usecases/ExportCsvDesHistoriquesIndicateursUseCase";
import { OptionsExport } from "@/server/chantiers/usecases/OptionsExport";
import { PrismaIndicateurRepository } from "@/server/chantiers/infrastructure/adapters/PrismaIndicateurRepository";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { ProfilEnum } from "@/shared/profil/ProfilEnum";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";

describe("ExportCsvDesHistoriquesIndicateursUseCase", () => {
  const jalonSelectionne = 2026;
  const jalonParDefaut = 2025;
  let exportCsvDesHistoriquesIndicateursUseCase: ExportCsvDesHistoriquesIndicateursUseCase;

  beforeEach(() => {
    exportCsvDesHistoriquesIndicateursUseCase =
      new ExportCsvDesHistoriquesIndicateursUseCase({
        indicateurRepository: new PrismaIndicateurRepository({
          prisma: new PrismaPilote(),
        }),
      });
  });

  async function creerChantierAvecIndicateurNational(
    chantierTerritoire: Partial<Prisma.chantier_territoireUncheckedCreateInput> = {},
  ) {
    const chantier = await fixtures.chantierIdentite({
      ministeres: ["MINEDU"],
    });
    await fixtures.chantierTerritoire({
      id: chantier.id,
      territoire_code: "NAT-FR",
      code_insee: "FR",
      maille: "NAT",
      zone_id: "FRANCE",
      est_applicable: true,
      ...chantierTerritoire,
    });
    const indicateur = await fixtures.indicateurIdentite({
      chantier_id: chantier.id,
      mailles_applicables: ["NAT"],
    });
    await fixtures.indicateurTerritoire({
      id: indicateur.id,
      chantier_id: chantier.id,
      territoire_code: "NAT-FR",
      code_insee: "FR",
      maille: "NAT",
      zone_id: "FRANCE",
      evolution_avancement: [{ date: new Date("2025-06-01"), valeur: 10 }],
    });
    return chantier;
  }

  async function exporterChantierIds(
    optionsExport: Partial<OptionsExport>,
    chantierIds: string[],
  ): Promise<string[]> {
    const lignes: string[][] = [];
    for await (const lot of exportCsvDesHistoriquesIndicateursUseCase.run({
      chantierIds,
      territoireCodes: ["NAT-FR"],
      profil: ProfilEnum.DITP_ADMIN,
      indicateurChunkSize: 10,
      jalon: jalonSelectionne,
      jalonParDefaut,
      optionsExport: {
        perimetreIds: [],
        estBarometre: false,
        territorialisation: [],
        listeStatuts: [],
        listeChantierId: [],
        listeMeteos: [],
        listeOptionsExport: [],
        territoireCode: undefined,
        estEnAlerteTauxAvancementNonCalculé: false,
        estEnAlerteÉcart: false,
        estEnAlerteBaisse: false,
        estEnAlerteMétéoNonRenseignée: false,
        estEnAlerteAbscenceTauxAvancementDepartemental: false,
        estEnAlertePossedePropositionsValeurAvancement: false,
        ...optionsExport,
      },
    })) {
      lignes.push(...lot);
    }
    const indexColonneChantierId = 5;
    return lignes.map((ligne) => ligne[indexColonneChantierId]);
  }

  describe("filtres « chantiers signalés »", () => {
    it(
      "« en écart » ne garde que les chantiers en écart sur le jalon par défaut",
      createIntegrationTest(async () => {
        // Given : chaque chantier est en écart sur une seule source, le mandat et le jalon sélectionné contredisant le jalon par défaut
        const chantierEnAlerte = await creerChantierAvecIndicateurNational({
          ecart: 0,
        });
        const chantierHorsAlerte = await creerChantierAvecIndicateurNational({
          ecart: -15,
        });
        for (const [chantier, ecartJalonParDefaut, ecartJalonSelectionne] of [
          [chantierEnAlerte, -15, 0],
          [chantierHorsAlerte, 0, -15],
        ] as const) {
          await fixtures.chantierTerritoireJalon({
            id: chantier.id,
            territoire_code: "NAT-FR",
            code_insee: "FR",
            maille: "NAT",
            zone_id: "FRANCE",
            jalon: jalonParDefaut,
            ecart: ecartJalonParDefaut,
          });
          await fixtures.chantierTerritoireJalon({
            id: chantier.id,
            territoire_code: "NAT-FR",
            code_insee: "FR",
            maille: "NAT",
            zone_id: "FRANCE",
            jalon: jalonSelectionne,
            ecart: ecartJalonSelectionne,
          });
        }

        // When
        const result = await exporterChantierIds({ estEnAlerteÉcart: true }, [
          chantierEnAlerte.id,
          chantierHorsAlerte.id,
        ]);

        // Then
        expect(result).toEqual([chantierEnAlerte.id]);
      }),
    );

    it(
      "« taux non calculé » ne garde que les chantiers sans taux sur le jalon par défaut",
      createIntegrationTest(async () => {
        // Given : le chantier en alerte n'a aucune ligne pour le jalon par défaut
        const chantierEnAlerte = await creerChantierAvecIndicateurNational({
          taux_avancement_mandat: 50,
        });
        await fixtures.chantierTerritoireJalon({
          id: chantierEnAlerte.id,
          territoire_code: "NAT-FR",
          code_insee: "FR",
          maille: "NAT",
          zone_id: "FRANCE",
          jalon: jalonSelectionne,
          taux_avancement: 50,
        });
        const chantierHorsAlerte = await creerChantierAvecIndicateurNational({
          taux_avancement_mandat: null,
        });
        await fixtures.chantierTerritoireJalon({
          id: chantierHorsAlerte.id,
          territoire_code: "NAT-FR",
          code_insee: "FR",
          maille: "NAT",
          zone_id: "FRANCE",
          jalon: jalonParDefaut,
          taux_avancement: 40,
        });
        await fixtures.chantierTerritoireJalon({
          id: chantierHorsAlerte.id,
          territoire_code: "NAT-FR",
          code_insee: "FR",
          maille: "NAT",
          zone_id: "FRANCE",
          jalon: jalonSelectionne,
          taux_avancement: null,
        });

        // When
        const result = await exporterChantierIds(
          { estEnAlerteTauxAvancementNonCalculé: true },
          [chantierEnAlerte.id, chantierHorsAlerte.id],
        );

        // Then
        expect(result).toEqual([chantierEnAlerte.id]);
      }),
    );

    it(
      "« absence de taux départemental » ne garde que les chantiers sans taux départemental sur le jalon par défaut",
      createIntegrationTest(async () => {
        // Given : chaque chantier a un territoire départemental applicable, dont le taux ne dépend que de la source lue
        const chantierEnAlerte = await creerChantierAvecIndicateurNational();
        const chantierHorsAlerte = await creerChantierAvecIndicateurNational();
        for (const [
          chantier,
          tauxMandat,
          tauxJalonParDefaut,
          tauxJalonSelectionne,
        ] of [
          [chantierEnAlerte, 50, null, 50],
          [chantierHorsAlerte, null, 40, null],
        ] as const) {
          await fixtures.chantierTerritoire({
            id: chantier.id,
            territoire_code: "DEPT-01",
            code_insee: "01",
            maille: "DEPT",
            zone_id: "D01",
            est_applicable: true,
            taux_avancement_mandat: tauxMandat,
          });
          await fixtures.chantierTerritoireJalon({
            id: chantier.id,
            territoire_code: "DEPT-01",
            code_insee: "01",
            maille: "DEPT",
            zone_id: "D01",
            jalon: jalonParDefaut,
            taux_avancement: tauxJalonParDefaut,
          });
          await fixtures.chantierTerritoireJalon({
            id: chantier.id,
            territoire_code: "DEPT-01",
            code_insee: "01",
            maille: "DEPT",
            zone_id: "D01",
            jalon: jalonSelectionne,
            taux_avancement: tauxJalonSelectionne,
          });
        }

        // When
        const result = await exporterChantierIds(
          { estEnAlerteAbscenceTauxAvancementDepartemental: true },
          [chantierEnAlerte.id, chantierHorsAlerte.id],
        );

        // Then
        expect(result).toEqual([chantierEnAlerte.id]);
      }),
    );
  });
});
