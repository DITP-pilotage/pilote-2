import { randomUUID } from "node:crypto";
import { chantier_territoire_jalon } from "@prisma/client";
import { ProfilEnum } from "@/shared/profil/ProfilEnum";
import { FiltreQueryParams } from "@/server/chantiers/app/contrats/FiltreQueryParams";
import { PrismaChantierRepository } from "@/server/chantiers/infrastructure/adapters/PrismaChantierRepository";
import { Utilisateur } from "@/server/gestion-utilisateur/domain/Utilisateur.interface";
import { OptionsExport } from "@/server/chantiers/usecases/OptionsExport";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { getPrisma } from "@/server/framework/persistence/PrismaTransaction";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";

describe("PrismaChantierRepository", () => {
  let prismaChantierRepository: PrismaChantierRepository;

  beforeEach(() => {
    prismaChantierRepository = new PrismaChantierRepository({
      prisma: new PrismaPilote(),
    });
  });

  describe("#recupererPourExports", () => {
    const optionsParDefaut: OptionsExport = {
      estBarometre: false,
      territorialisation: [],
      perimetreIds: [],
      listeChantierId: [],
      listeMeteos: [],
      listeStatuts: [],
      listeOptionsExport: [],
      territoireCode: undefined,
      estEnAlerteTauxAvancementNonCalculé: false,
      estEnAlerteÉcart: false,
      estEnAlerteBaisse: false,
      estEnAlerteAbscenceTauxAvancementDepartemental: false,
      estEnAlerteMétéoNonRenseignée: false,
      estEnAlertePossedePropositionsValeurAvancement: false,
    };

    describe("filtrage", () => {
      it(
        "doit retourner null si le chantier n'existe pas",
        createIntegrationTest(async () => {
          // When
          const result = await prismaChantierRepository.recupererPourExports(
            randomUUID(),
            ["NAT-FR"],
            optionsParDefaut,
            2025,
            2025,
          );

          // Then
          expect(result).toBeNull();
        }),
      );

      it(
        "doit retourner null si le chantier n'a aucun ministère",
        createIntegrationTest(async () => {
          // Given
          const chantier = await fixtures.chantierIdentite({ ministeres: [] });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            territoire_code: "NAT-FR",
            code_insee: "FR",
            maille: "NAT",
            zone_id: "FRANCE",
            est_applicable: true,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["NAT-FR"],
            optionsParDefaut,
            2025,
            2025,
          );

          // Then
          expect(result).toBeNull();
        }),
      );

      it(
        "doit exclure les territoires absents de territoireCodesLecture",
        createIntegrationTest(async () => {
          // Given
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
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            territoire_code: "REG-84",
            code_insee: "84",
            maille: "REG",
            zone_id: "R84",
            est_applicable: true,
          });

          // When : seul NAT-FR est demandé
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["NAT-FR"],
            optionsParDefaut,
            2025,
            2025,
          );

          // Then
          expect(result).toEqual([
            expect.objectContaining({ maille: "NAT", codeInsee: "FR" }),
          ]);
        }),
      );

      it(
        "doit exclure les territoires dont la météo ne correspond pas à listeMeteos",
        createIntegrationTest(async () => {
          // Given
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
            meteo: "SOLEIL",
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            territoire_code: "REG-84",
            code_insee: "84",
            maille: "REG",
            zone_id: "R84",
            est_applicable: true,
            meteo: "NUAGE",
          });

          // When : seuls les territoires avec météo SOLEIL sont demandés
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["NAT-FR", "REG-84"],
            { ...optionsParDefaut, listeMeteos: ["SOLEIL"] },
            2025,
            2025,
          );

          // Then
          expect(result).toEqual([
            expect.objectContaining({ maille: "NAT", météo: "SOLEIL" }),
          ]);
        }),
      );
    });

    describe("taux d'avancement", () => {
      it(
        "doit retourner le taux d'avancement du jalon demandé pour chaque territoire",
        createIntegrationTest(async () => {
          // Given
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
          });
          // Jalon 2024 — ne doit pas apparaître
          await fixtures.chantierTerritoireJalon({
            id: chantier.id,
            territoire_code: "NAT-FR",
            code_insee: "FR",
            maille: "NAT",
            zone_id: "FRANCE",
            jalon: 2024,
            taux_avancement: 30,
          });
          // Jalon 2025 — attendu
          await fixtures.chantierTerritoireJalon({
            id: chantier.id,
            territoire_code: "NAT-FR",
            code_insee: "FR",
            maille: "NAT",
            zone_id: "FRANCE",
            jalon: 2025,
            taux_avancement: 75,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["NAT-FR"],
            optionsParDefaut,
            2025,
            2025,
          );

          // Then
          expect(result).toEqual([
            expect.objectContaining({ tauxDAvancement: 75 }),
          ]);
        }),
      );

      it(
        "doit retourner null pour tauxDAvancement si aucun jalon n'existe pour ce territoire",
        createIntegrationTest(async () => {
          // Given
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
          });

          // When : aucun chantier_territoire_jalon créé
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["NAT-FR"],
            optionsParDefaut,
            2025,
            2025,
          );

          // Then
          expect(result).toEqual([
            expect.objectContaining({ tauxDAvancement: null }),
          ]);
        }),
      );

      it(
        "doit retourner tauxDAvancementNational, tauxDAvancementRégional et tauxDAvancementDépartemental depuis les jalons de chaque niveau pour une maille DEPT",
        createIntegrationTest(async () => {
          // Given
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
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            territoire_code: "REG-84",
            code_insee: "84",
            maille: "REG",
            zone_id: "R84",
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            territoire_code: "DEPT-01",
            code_insee: "01",
            maille: "DEPT",
            zone_id: "D01",
            est_applicable: true,
          });
          await fixtures.chantierTerritoireJalon({
            id: chantier.id,
            territoire_code: "NAT-FR",
            code_insee: "FR",
            maille: "NAT",
            zone_id: "FRANCE",
            jalon: 2025,
            taux_avancement: 50,
          });
          await fixtures.chantierTerritoireJalon({
            id: chantier.id,
            territoire_code: "REG-84",
            code_insee: "84",
            maille: "REG",
            zone_id: "R84",
            jalon: 2025,
            taux_avancement: 65,
          });
          await fixtures.chantierTerritoireJalon({
            id: chantier.id,
            territoire_code: "DEPT-01",
            code_insee: "01",
            maille: "DEPT",
            zone_id: "D01",
            jalon: 2025,
            taux_avancement: 80,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["DEPT-01"],
            optionsParDefaut,
            2025,
            2025,
          );

          // Then
          expect(result).toEqual([
            expect.objectContaining({
              tauxDAvancement: 80,
              tauxDAvancementDépartemental: 80,
              tauxDAvancementRégional: 65,
              tauxDAvancementNational: 50,
            }),
          ]);
        }),
      );
    });

    describe("proposition avancement", () => {
      it(
        "aUnePropositionsValeurAvancement est faux au niveau national, si le chantier ne possède aucune proposition sur aucun territoire",
        createIntegrationTest(async () => {
          // Given
          const optionsPourExport: OptionsExport = {
            estBarometre: true,
            territorialisation: ["regionale", "departementale"],
            perimetreIds: [],
            listeChantierId: [],
            listeMeteos: [],
            listeStatuts: [],
            listeOptionsExport: [],
            territoireCode: undefined,
            estEnAlerteTauxAvancementNonCalculé: false,
            estEnAlerteÉcart: false,
            estEnAlerteBaisse: false,
            estEnAlerteAbscenceTauxAvancementDepartemental: false,
            estEnAlerteMétéoNonRenseignée: false,
            estEnAlertePossedePropositionsValeurAvancement: false,
          };

          const chantier = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "NAT",
            code_insee: "FR",
            territoire_code: "NAT-FR",
            zone_id: "FRANCE",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "01",
            territoire_code: "DEPT-01",
            zone_id: "D01",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "02",
            territoire_code: "DEPT-02",
            zone_id: "D02",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "REG",
            code_insee: "84",
            territoire_code: "REG-84",
            zone_id: "R84",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["NAT-FR"],
            optionsPourExport,
            2025,
            2025,
          );

          // Then
          expect(result).toHaveLength(1);
          expect(result![0].aUnePropositionsValeurAvancement).toBeFalse();
        }),
      );

      it(
        "aUnePropositionsValeurAvancement est vrai au niveau national, si le chantier possède au moins une proposition sur un territoire",
        createIntegrationTest(async () => {
          // Given
          const optionsPourExport: OptionsExport = {
            estBarometre: true,
            territorialisation: ["regionale", "departementale"],
            perimetreIds: [],
            listeChantierId: [],
            listeMeteos: [],
            listeStatuts: [],
            listeOptionsExport: [],
            territoireCode: undefined,
            estEnAlerteTauxAvancementNonCalculé: false,
            estEnAlerteÉcart: false,
            estEnAlerteBaisse: false,
            estEnAlerteAbscenceTauxAvancementDepartemental: false,
            estEnAlerteMétéoNonRenseignée: false,
            estEnAlertePossedePropositionsValeurAvancement: false,
          };

          const chantier = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "NAT",
            code_insee: "FR",
            territoire_code: "NAT-FR",
            zone_id: "FRANCE",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "01",
            territoire_code: "DEPT-01",
            zone_id: "D01",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          // DEPT-02 possède une proposition
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "02",
            territoire_code: "DEPT-02",
            zone_id: "D02",
            nombre_propositions_valeur_actuelle: 1,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "REG",
            code_insee: "84",
            territoire_code: "REG-84",
            zone_id: "R84",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["NAT-FR"],
            optionsPourExport,
            2025,
            2025,
          );

          // Then
          expect(result).toHaveLength(1);
          expect(result![0].aUnePropositionsValeurAvancement).toBeTrue();
        }),
      );

      it(
        "aUnePropositionsValeurAvancement est vrai au niveau regional, si le chantier possède une proposition sur la région",
        createIntegrationTest(async () => {
          // Given
          const optionsPourExport: OptionsExport = {
            estBarometre: true,
            territorialisation: ["regionale", "departementale"],
            perimetreIds: [],
            listeChantierId: [],
            listeMeteos: [],
            listeStatuts: [],
            listeOptionsExport: [],
            territoireCode: undefined,
            estEnAlerteTauxAvancementNonCalculé: false,
            estEnAlerteÉcart: false,
            estEnAlerteBaisse: false,
            estEnAlerteAbscenceTauxAvancementDepartemental: false,
            estEnAlerteMétéoNonRenseignée: false,
            estEnAlertePossedePropositionsValeurAvancement: false,
          };

          const chantier = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "NAT",
            code_insee: "FR",
            territoire_code: "NAT-FR",
            zone_id: "FRANCE",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "01",
            territoire_code: "DEPT-01",
            zone_id: "D01",
            est_applicable: true,
            nombre_propositions_valeur_actuelle: 0,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "02",
            territoire_code: "DEPT-02",
            zone_id: "D02",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          // REG-84 possède une proposition
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "REG",
            code_insee: "84",
            territoire_code: "REG-84",
            zone_id: "R84",
            nombre_propositions_valeur_actuelle: 1,
            est_applicable: true,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["REG-84"],
            optionsPourExport,
            2025,
            2025,
          );

          // Then
          expect(result).toHaveLength(1);
          expect(result![0].aUnePropositionsValeurAvancement).toBeTrue();
        }),
      );

      it(
        "aUnePropositionsValeurAvancement est vrai au niveau regional, si le chantier possède une proposition sur un département enfant",
        createIntegrationTest(async () => {
          // Given
          const optionsPourExport: OptionsExport = {
            estBarometre: true,
            territorialisation: ["regionale", "departementale"],
            perimetreIds: [],
            listeChantierId: [],
            listeMeteos: [],
            listeStatuts: [],
            listeOptionsExport: [],
            territoireCode: undefined,
            estEnAlerteTauxAvancementNonCalculé: false,
            estEnAlerteÉcart: false,
            estEnAlerteBaisse: false,
            estEnAlerteAbscenceTauxAvancementDepartemental: false,
            estEnAlerteMétéoNonRenseignée: false,
            estEnAlertePossedePropositionsValeurAvancement: false,
          };

          const chantier = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "NAT",
            code_insee: "FR",
            territoire_code: "NAT-FR",
            zone_id: "FRANCE",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          // DEPT-01 possède une proposition (département enfant de REG-84)
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "01",
            territoire_code: "DEPT-01",
            zone_id: "D01",
            nombre_propositions_valeur_actuelle: 1,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "02",
            territoire_code: "DEPT-02",
            zone_id: "D02",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "REG",
            code_insee: "84",
            territoire_code: "REG-84",
            zone_id: "R84",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["REG-84"],
            optionsPourExport,
            2025,
            2025,
          );

          // Then
          expect(result).toHaveLength(1);
          expect(result![0].aUnePropositionsValeurAvancement).toBeTrue();
        }),
      );

      it(
        "aUnePropositionsValeurAvancement est faux au niveau regional, si le chantier ne possède aucune proposition sur la région ou sur un département enfant",
        createIntegrationTest(async () => {
          // Given
          const optionsPourExport: OptionsExport = {
            estBarometre: true,
            territorialisation: ["regionale", "departementale"],
            perimetreIds: [],
            listeChantierId: [],
            listeMeteos: [],
            listeStatuts: [],
            listeOptionsExport: [],
            territoireCode: undefined,
            estEnAlerteTauxAvancementNonCalculé: false,
            estEnAlerteÉcart: false,
            estEnAlerteBaisse: false,
            estEnAlerteAbscenceTauxAvancementDepartemental: false,
            estEnAlerteMétéoNonRenseignée: false,
            estEnAlertePossedePropositionsValeurAvancement: false,
          };

          const chantier = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "NAT",
            code_insee: "FR",
            territoire_code: "NAT-FR",
            zone_id: "FRANCE",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "01",
            territoire_code: "DEPT-01",
            zone_id: "D01",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          // DEPT-02 a une proposition mais n'est pas enfant de REG-84
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "02",
            territoire_code: "DEPT-02",
            zone_id: "D02",
            nombre_propositions_valeur_actuelle: 1,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "REG",
            code_insee: "84",
            territoire_code: "REG-84",
            zone_id: "R84",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["REG-84"],
            optionsPourExport,
            2025,
            2025,
          );

          // Then
          expect(result).toHaveLength(1);
          expect(result![0].aUnePropositionsValeurAvancement).toBeFalse();
        }),
      );

      it(
        "aUnePropositionsValeurAvancement est vrai au niveau departemental, si le chantier possède une proposition sur le département",
        createIntegrationTest(async () => {
          // Given
          const optionsPourExport: OptionsExport = {
            estBarometre: true,
            territorialisation: ["regionale", "departementale"],
            perimetreIds: [],
            listeChantierId: [],
            listeMeteos: [],
            listeStatuts: [],
            listeOptionsExport: [],
            territoireCode: undefined,
            estEnAlerteTauxAvancementNonCalculé: false,
            estEnAlerteÉcart: false,
            estEnAlerteBaisse: false,
            estEnAlerteAbscenceTauxAvancementDepartemental: false,
            estEnAlerteMétéoNonRenseignée: false,
            estEnAlertePossedePropositionsValeurAvancement: false,
          };

          const chantier = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "NAT",
            code_insee: "FR",
            territoire_code: "NAT-FR",
            zone_id: "FRANCE",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          // DEPT-01 possède une proposition
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "01",
            territoire_code: "DEPT-01",
            zone_id: "D01",
            nombre_propositions_valeur_actuelle: 1,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "02",
            territoire_code: "DEPT-02",
            zone_id: "D02",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "REG",
            code_insee: "84",
            territoire_code: "REG-84",
            zone_id: "R84",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["DEPT-01"],
            optionsPourExport,
            2025,
            2025,
          );

          // Then
          expect(result).toHaveLength(1);
          expect(result![0].aUnePropositionsValeurAvancement).toBeTrue();
        }),
      );

      it(
        "aUnePropositionsValeurAvancement est faux au niveau departemental, si le chantier ne possède pas de proposition sur le département",
        createIntegrationTest(async () => {
          // Given
          const optionsPourExport: OptionsExport = {
            estBarometre: true,
            territorialisation: ["regionale", "departementale"],
            perimetreIds: [],
            listeChantierId: [],
            listeMeteos: [],
            listeStatuts: [],
            listeOptionsExport: [],
            territoireCode: undefined,
            estEnAlerteTauxAvancementNonCalculé: false,
            estEnAlerteÉcart: false,
            estEnAlerteBaisse: false,
            estEnAlerteAbscenceTauxAvancementDepartemental: false,
            estEnAlerteMétéoNonRenseignée: false,
            estEnAlertePossedePropositionsValeurAvancement: false,
          };

          const chantier = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "NAT",
            code_insee: "FR",
            territoire_code: "NAT-FR",
            zone_id: "FRANCE",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "01",
            territoire_code: "DEPT-01",
            zone_id: "D01",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });
          // DEPT-02 a une proposition mais on demande DEPT-01
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "02",
            territoire_code: "DEPT-02",
            zone_id: "D02",
            nombre_propositions_valeur_actuelle: 1,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "REG",
            code_insee: "84",
            territoire_code: "REG-84",
            zone_id: "R84",
            nombre_propositions_valeur_actuelle: 0,
            est_applicable: true,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["DEPT-01"],
            optionsPourExport,
            2025,
            2025,
          );

          // Then
          expect(result).toHaveLength(1);
          expect(result![0].aUnePropositionsValeurAvancement).toBeFalse();
        }),
      );
    });

    describe("AUnTauxAvancementDepartemental", () => {
      it(
        "aUnTauxAvancementDepartemental est vrai, si le chantier ne possède aucun département applicable",
        createIntegrationTest(async () => {
          // Given
          const optionsPourExport: OptionsExport = {
            estBarometre: true,
            territorialisation: ["regionale", "departementale"],
            perimetreIds: [],
            listeChantierId: [],
            listeMeteos: [],
            listeStatuts: [],
            listeOptionsExport: [],
            territoireCode: undefined,
            estEnAlerteTauxAvancementNonCalculé: false,
            estEnAlerteÉcart: false,
            estEnAlerteBaisse: false,
            estEnAlerteAbscenceTauxAvancementDepartemental: false,
            estEnAlerteMétéoNonRenseignée: false,
            estEnAlertePossedePropositionsValeurAvancement: false,
          };

          const chantier = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "NAT",
            code_insee: "FR",
            territoire_code: "NAT-FR",
            zone_id: "FRANCE",
            taux_avancement_mandat: 20,
            est_applicable: true,
          });
          // Départements non applicables
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "01",
            territoire_code: "DEPT-01",
            zone_id: "D01",
            taux_avancement_mandat: null,
            est_applicable: false,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "02",
            territoire_code: "DEPT-02",
            zone_id: "D02",
            taux_avancement_mandat: null,
            est_applicable: false,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "REG",
            code_insee: "84",
            territoire_code: "REG-84",
            zone_id: "R84",
            taux_avancement_mandat: 10,
            est_applicable: true,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["NAT-FR"],
            optionsPourExport,
            2025,
            2025,
          );

          // Then
          expect(result).toHaveLength(1);
          expect(result![0].aUnTauxAvancementDepartemental).toBeTrue();
        }),
      );

      it(
        "aUnTauxAvancementDepartemental est vrai, si le chantier possède au moins un département avec un taux d'avancement non null",
        createIntegrationTest(async () => {
          // Given
          const optionsPourExport: OptionsExport = {
            estBarometre: true,
            territorialisation: ["regionale", "departementale"],
            perimetreIds: [],
            listeChantierId: [],
            listeMeteos: [],
            listeStatuts: [],
            listeOptionsExport: [],
            territoireCode: undefined,
            estEnAlerteTauxAvancementNonCalculé: false,
            estEnAlerteÉcart: false,
            estEnAlerteBaisse: false,
            estEnAlerteAbscenceTauxAvancementDepartemental: false,
            estEnAlerteMétéoNonRenseignée: false,
            estEnAlertePossedePropositionsValeurAvancement: false,
          };

          const chantier1 = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierIdentite({
            nom: "Chantier 002",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierTerritoire({
            id: chantier1.id,
            maille: "NAT",
            code_insee: "FR",
            territoire_code: "NAT-FR",
            zone_id: "FRANCE",
            taux_avancement_mandat: 20,
            est_applicable: true,
          });
          // DEPT-01 a un taux non null
          await fixtures.chantierTerritoire({
            id: chantier1.id,
            maille: "DEPT",
            code_insee: "01",
            territoire_code: "DEPT-01",
            zone_id: "D01",
            taux_avancement_mandat: 30,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier1.id,
            maille: "DEPT",
            code_insee: "02",
            territoire_code: "DEPT-02",
            zone_id: "D02",
            taux_avancement_mandat: null,
            est_applicable: true,
          });

          // DEPT-01 a un taux non null pour le jalon par défaut (2025), mais pas pour le jalon sélectionné (2026)
          await fixtures.chantierTerritoireJalon({
            id: chantier1.id,
            territoire_code: "DEPT-01",
            code_insee: "01",
            maille: "DEPT",
            zone_id: "D01",
            jalon: 2025,
            taux_avancement: 30,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier1.id,
            ["NAT-FR"],
            optionsPourExport,
            2026,
            2025,
          );

          // Then
          expect(result).toHaveLength(1);
          expect(result![0].aUnTauxAvancementDepartemental).toBeTrue();
        }),
      );

      it(
        "aUnTauxAvancementDepartemental est faux, si le chantier ne possède aucun département avec un taux d'avancement non null",
        createIntegrationTest(async () => {
          // Given
          const optionsPourExport: OptionsExport = {
            estBarometre: true,
            territorialisation: ["regionale", "departementale"],
            perimetreIds: [],
            listeChantierId: [],
            listeMeteos: [],
            listeStatuts: [],
            listeOptionsExport: [],
            territoireCode: undefined,
            estEnAlerteTauxAvancementNonCalculé: false,
            estEnAlerteÉcart: false,
            estEnAlerteBaisse: false,
            estEnAlerteAbscenceTauxAvancementDepartemental: false,
            estEnAlerteMétéoNonRenseignée: false,
            estEnAlertePossedePropositionsValeurAvancement: false,
          };

          const chantier = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "NAT",
            code_insee: "FR",
            territoire_code: "NAT-FR",
            zone_id: "FRANCE",
            taux_avancement_mandat: 20,
            est_applicable: true,
          });
          // Tous les départements ont taux_avancement_mandat null
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "01",
            territoire_code: "DEPT-01",
            zone_id: "D01",
            taux_avancement_mandat: null,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "DEPT",
            code_insee: "02",
            territoire_code: "DEPT-02",
            zone_id: "D02",
            taux_avancement_mandat: null,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier.id,
            maille: "REG",
            code_insee: "84",
            territoire_code: "REG-84",
            zone_id: "R84",
            taux_avancement_mandat: 10,
            est_applicable: true,
          });

          // Tous les jalons par défaut (2025) ont un taux null, le jalon sélectionné (2026) n'existe pas
          await fixtures.chantierTerritoireJalon({
            id: chantier.id,
            territoire_code: "DEPT-01",
            code_insee: "01",
            maille: "DEPT",
            zone_id: "D01",
            jalon: 2025,
            taux_avancement: null,
          });
          await fixtures.chantierTerritoireJalon({
            id: chantier.id,
            territoire_code: "DEPT-02",
            code_insee: "02",
            maille: "DEPT",
            zone_id: "D02",
            jalon: 2025,
            taux_avancement: null,
          });

          // When
          const result = await prismaChantierRepository.recupererPourExports(
            chantier.id,
            ["NAT-FR"],
            optionsPourExport,
            2026,
            2025,
          );

          // Then
          expect(result).toHaveLength(1);
          expect(result![0].aUnTauxAvancementDepartemental).toBeFalse();
        }),
      );
    });
  });

  describe("#récupérerDonneesChantier", () => {
    const creerTerritoiresChantier = async (
      chantierId: string,
      {
        estApplicableNational = true,
        estApplicableRegional = true,
        avecDepartement = true,
      }: {
        estApplicableNational?: boolean;
        estApplicableRegional?: boolean;
        avecDepartement?: boolean;
      } = {},
    ) => {
      await fixtures.chantierTerritoire({
        id: chantierId,
        territoire_code: "NAT-FR",
        code_insee: "FR",
        maille: "NAT",
        zone_id: "FRANCE",
        est_applicable: estApplicableNational,
        taux_avancement_mandat: 11,
      });
      await fixtures.chantierTerritoire({
        id: chantierId,
        territoire_code: "REG-84",
        code_insee: "84",
        maille: "REG",
        zone_id: "R84",
        est_applicable: estApplicableRegional,
        taux_avancement_mandat: 22,
      });
      if (avecDepartement) {
        await fixtures.chantierTerritoire({
          id: chantierId,
          territoire_code: "DEPT-01",
          code_insee: "01",
          maille: "DEPT",
          zone_id: "D01",
          est_applicable: true,
          taux_avancement_mandat: 33,
        });
      }
    };

    const creerJalons = async (
      chantierId: string,
      jalon: number,
      {
        national,
        regional,
        departemental,
      }: { national?: number; regional?: number; departemental?: number },
    ) => {
      if (national !== undefined) {
        await fixtures.chantierTerritoireJalon({
          id: chantierId,
          territoire_code: "NAT-FR",
          code_insee: "FR",
          maille: "NAT",
          zone_id: "FRANCE",
          jalon,
          taux_avancement: national,
        });
      }
      if (regional !== undefined) {
        await fixtures.chantierTerritoireJalon({
          id: chantierId,
          territoire_code: "REG-84",
          code_insee: "84",
          maille: "REG",
          zone_id: "R84",
          jalon,
          taux_avancement: regional,
        });
      }
      if (departemental !== undefined) {
        await fixtures.chantierTerritoireJalon({
          id: chantierId,
          territoire_code: "DEPT-01",
          code_insee: "01",
          maille: "DEPT",
          zone_id: "D01",
          jalon,
          taux_avancement: departemental,
        });
      }
    };

    it(
      "doit lire les taux du département, de sa région et du national sur le jalon demandé",
      createIntegrationTest(async () => {
        // Given
        const chantier = await fixtures.chantierIdentite({
          ministeres: ["MINEDU"],
        });
        await creerTerritoiresChantier(chantier.id);
        await creerJalons(chantier.id, 2026, {
          national: 0,
          regional: 65,
          departemental: 80,
        });
        // Jalon 2025 : ne doit pas être lu
        await creerJalons(chantier.id, 2025, { departemental: 10 });

        // When
        const result = await prismaChantierRepository.récupérerDonneesChantier(
          chantier.id,
          ["DEPT-01"],
          2026,
        );

        // Then
        expect(result).toEqual([
          expect.objectContaining({
            territoireCode: "DEPT-01",
            tauxDAvancementDépartemental: 80,
            tauxDAvancementRégional: 65,
            tauxDAvancementNational: 0,
          }),
        ]);
      }),
    );

    it(
      "doit renvoyer un taux départemental null pour une région",
      createIntegrationTest(async () => {
        // Given
        const chantier = await fixtures.chantierIdentite({
          ministeres: ["MINEDU"],
        });
        await creerTerritoiresChantier(chantier.id, { avecDepartement: false });
        await creerJalons(chantier.id, 2026, { national: 50, regional: 65 });

        // When
        const result = await prismaChantierRepository.récupérerDonneesChantier(
          chantier.id,
          ["REG-84"],
          2026,
        );

        // Then
        expect(result).toEqual([
          expect.objectContaining({
            territoireCode: "REG-84",
            tauxDAvancementDépartemental: null,
            tauxDAvancementRégional: 65,
            tauxDAvancementNational: 50,
          }),
        ]);
      }),
    );

    it(
      "doit renvoyer des taux null si aucun jalon n'existe pour l'année demandée",
      createIntegrationTest(async () => {
        // Given
        const chantier = await fixtures.chantierIdentite({
          ministeres: ["MINEDU"],
        });
        await creerTerritoiresChantier(chantier.id);
        await creerJalons(chantier.id, 2025, {
          national: 50,
          regional: 65,
          departemental: 80,
        });

        // When
        const result = await prismaChantierRepository.récupérerDonneesChantier(
          chantier.id,
          ["DEPT-01"],
          2026,
        );

        // Then
        expect(result).toEqual([
          expect.objectContaining({
            tauxDAvancementDépartemental: null,
            tauxDAvancementRégional: null,
            tauxDAvancementNational: null,
          }),
        ]);
      }),
    );

    it(
      "doit renvoyer des taux régional et national null si la région et le national ne sont pas applicables",
      createIntegrationTest(async () => {
        // Given
        const chantier = await fixtures.chantierIdentite({
          ministeres: ["MINEDU"],
        });
        await creerTerritoiresChantier(chantier.id, {
          estApplicableNational: false,
          estApplicableRegional: false,
        });
        await creerJalons(chantier.id, 2026, {
          national: 50,
          regional: 65,
          departemental: 80,
        });

        // When
        const result = await prismaChantierRepository.récupérerDonneesChantier(
          chantier.id,
          ["DEPT-01"],
          2026,
        );

        // Then
        expect(result).toEqual([
          expect.objectContaining({
            tauxDAvancementDépartemental: 80,
            tauxDAvancementRégional: null,
            tauxDAvancementNational: null,
          }),
        ]);
      }),
    );
  });

  describe("#recupererLesEntreesDUnChantier", () => {
    test(
      "Quand on le chantier demandé n'existe pas, doit remonter une erreur en cas de chantier non trouvé",
      createIntegrationTest(async () => {
        // Given
        const chantier = await fixtures.chantierIdentite({
          nom: "Chantier 001",
        });
        await fixtures.chantierTerritoire({
          id: chantier.id,
          territoire_code: "NAT-FR",
          code_insee: "FR",
          maille: "NAT",
          zone_id: "FRANCE",
        });
        const chantierInexistantId = randomUUID();

        const habilitation = {
          lecture: {
            chantiers: [chantier.id, chantierInexistantId],
            territoires: ["NAT-FR"],
          },
        } as unknown as Utilisateur["habilitations"];

        const profil = ProfilEnum.DITP_ADMIN;

        // When
        const request = async () => {
          await prismaChantierRepository.recupererLesEntreesDUnChantier(
            chantierInexistantId,
            habilitation,
            profil,
            2024,
          );
        };

        // Then
        await expect(request).rejects.toThrow(
          `chantier '${chantierInexistantId}' non trouvé`,
        );
      }),
    );

    test(
      "quand on est un profil territorial, doit renvoyer la liste des chantiers sans la maille nationale",
      createIntegrationTest(async () => {
        // Given
        const chantier = await fixtures.chantierIdentite({
          nom: "Chantier 001",
        });
        await fixtures.chantierTerritoire({
          id: chantier.id,
          territoire_code: "NAT-FR",
          code_insee: "FR",
          maille: "NAT",
          zone_id: "FRANCE",
        });
        await fixtures.chantierTerritoire({
          id: chantier.id,
          territoire_code: "DEPT-87",
          code_insee: "87",
          maille: "DEPT",
          zone_id: "D87",
        });
        await fixtures.chantierTerritoire({
          id: chantier.id,
          territoire_code: "DEPT-88",
          code_insee: "87",
          maille: "DEPT",
          zone_id: "D87",
        });

        const habilitation = {
          lecture: {
            chantiers: [chantier.id, randomUUID()],
            territoires: ["DEPT-87"],
          },
        } as unknown as Utilisateur["habilitations"];

        const profil = ProfilEnum.COORDINATEUR_DEPARTEMENT;

        // When
        const listeChantier =
          await prismaChantierRepository.recupererLesEntreesDUnChantier(
            chantier.id,
            habilitation,
            profil,
            2024,
          );

        // Then
        expect(listeChantier.nom).toEqual("Chantier 001");
        expect(
          listeChantier.chantier_territoire.map(
            (chantierTerritoire) => chantierTerritoire.territoire_code,
          ),
        ).toContainEqual("DEPT-87");
      }),
    );

    test(
      "quand on n'est pas un profil territorial, doit renvoyer la liste des chantiers avec la maille nationale",
      createIntegrationTest(async () => {
        // Given
        const chantier1 = await fixtures.chantierIdentite({
          nom: "Chantier 001",
        });
        const chantier2 = await fixtures.chantierIdentite({
          nom: "Chantier 002",
        });
        await fixtures.chantierTerritoire({
          id: chantier2.id,
          territoire_code: "NAT-FR",
          code_insee: "FR",
          maille: "NAT",
          zone_id: "FRANCE",
        });
        await fixtures.chantierTerritoire({
          id: chantier1.id,
          territoire_code: "NAT-FR",
          code_insee: "FR",
          maille: "NAT",
          zone_id: "FRANCE",
        });
        await fixtures.chantierTerritoire({
          id: chantier1.id,
          territoire_code: "DEPT-87",
          code_insee: "87",
          maille: "DEPT",
          zone_id: "D87",
        });
        await fixtures.chantierTerritoireJalon({
          id: chantier1.id,
          territoire_code: "DEPT-87",
          code_insee: "87",
          maille: "DEPT",
          zone_id: "D87",
          jalon: 2024,
          taux_avancement: 10,
        });
        await fixtures.chantierTerritoireJalon({
          id: chantier1.id,
          territoire_code: "DEPT-87",
          code_insee: "87",
          maille: "DEPT",
          zone_id: "D87",
          jalon: 2025,
          taux_avancement: 12,
        });
        await fixtures.chantierTerritoire({
          id: chantier1.id,
          territoire_code: "DEPT-88",
          code_insee: "88",
          maille: "DEPT",
          zone_id: "D88",
        });
        await fixtures.chantierTerritoireJalon({
          id: chantier1.id,
          territoire_code: "DEPT-88",
          code_insee: "88",
          maille: "DEPT",
          zone_id: "D88",
          jalon: 2024,
          taux_avancement: 10,
        });
        await fixtures.chantierTerritoireJalon({
          id: chantier1.id,
          territoire_code: "DEPT-88",
          code_insee: "88",
          maille: "DEPT",
          zone_id: "D88",
          jalon: 2025,
          taux_avancement: 12,
        });

        const habilitation = {
          lecture: {
            chantiers: [chantier1.id, chantier2.id],
            territoires: ["DEPT-87"],
          },
        } as unknown as Utilisateur["habilitations"];

        const profil = ProfilEnum.DITP_ADMIN;

        // When
        const listeChantier =
          await prismaChantierRepository.recupererLesEntreesDUnChantier(
            chantier1.id,
            habilitation,
            profil,
            2024,
          );

        // Then
        expect(listeChantier.nom).toEqual("Chantier 001");
        expect(listeChantier.chantier_territoire).toHaveLength(2);
        expect(
          listeChantier.chantier_territoire.map(
            (chantierTerritoire) => chantierTerritoire.territoire_code,
          ),
        ).toIncludeAllMembers(["NAT-FR", "DEPT-87"]);
        expect(
          listeChantier.chantier_territoire.find(
            (chantierTerritoire) =>
              chantierTerritoire.territoire_code === "DEPT-87",
          )?.chantier_territoire_jalon,
        ).toIncludeAllPartialMembers<Partial<chantier_territoire_jalon>>([
          {
            taux_avancement: 10,
          },
        ]);
      }),
    );
  });

  describe("#récupérerChantierIdsEnLectureOrdonnésParNomAvecOptions", () => {
    it(
      "quand on a l'option estBarometre et territorialisation à ['regionale', 'departementale'], doit remonter les chantiers ids contenant soit les chantiers du barometre soit territorialisé",
      createIntegrationTest(async () => {
        // Given
        const chantier1 = await fixtures.chantierIdentite({
          nom: "Chantier 001",
          est_barometre: true,
          est_territorialise: true,
        });
        const chantier2 = await fixtures.chantierIdentite({
          nom: "Chantier 002",
          est_barometre: true,
          est_territorialise: false,
        });
        const chantier3 = await fixtures.chantierIdentite({
          nom: "Chantier 003",
          est_barometre: false,
          est_territorialise: true,
        });
        const chantier4 = await fixtures.chantierIdentite({
          nom: "Chantier 004",
          est_barometre: false,
          est_territorialise: false,
        });

        const optionsPourExport: OptionsExport = {
          estBarometre: true,
          territorialisation: ["regionale", "departementale"],
          perimetreIds: [],
          listeChantierId: [],
          listeMeteos: [],
          listeStatuts: [],
          listeOptionsExport: [],
          territoireCode: undefined,
          estEnAlerteTauxAvancementNonCalculé: false,
          estEnAlerteÉcart: false,
          estEnAlerteBaisse: false,
          estEnAlerteAbscenceTauxAvancementDepartemental: false,
          estEnAlerteMétéoNonRenseignée: false,
          estEnAlertePossedePropositionsValeurAvancement: false,
        };

        // When
        const result =
          await prismaChantierRepository.récupérerChantierIdsEnLectureOrdonnésParNomAvecOptions(
            [chantier1.id, chantier2.id, chantier3.id, chantier4.id],
            optionsPourExport,
          );

        // Then
        expect(result).toEqual([chantier1.id]);
      }),
    );

    it(
      "quand on a l'option estBarometre est a false et estTerritorialise à false, doit remonter les chantiers ids contenant les chantiers du barometre",
      createIntegrationTest(async () => {
        // Given
        const chantier1 = await fixtures.chantierIdentite({
          nom: "Chantier 001",
          est_barometre: true,
          est_territorialise: true,
        });
        const chantier2 = await fixtures.chantierIdentite({
          nom: "Chantier 002",
          est_barometre: true,
          est_territorialise: false,
        });
        const chantier3 = await fixtures.chantierIdentite({
          nom: "Chantier 003",
          est_barometre: false,
          est_territorialise: true,
        });
        const chantier4 = await fixtures.chantierIdentite({
          nom: "Chantier 004",
          est_barometre: false,
          est_territorialise: false,
        });

        const optionsPourExport: OptionsExport = {
          estBarometre: true,
          territorialisation: [],
          perimetreIds: [],
          listeChantierId: [],
          listeMeteos: [],
          listeStatuts: [],
          listeOptionsExport: [],
          territoireCode: undefined,
          estEnAlerteTauxAvancementNonCalculé: false,
          estEnAlerteÉcart: false,
          estEnAlerteBaisse: false,
          estEnAlerteAbscenceTauxAvancementDepartemental: false,
          estEnAlerteMétéoNonRenseignée: false,
          estEnAlertePossedePropositionsValeurAvancement: false,
        };

        // When
        const result =
          await prismaChantierRepository.récupérerChantierIdsEnLectureOrdonnésParNomAvecOptions(
            [chantier1.id, chantier2.id, chantier3.id, chantier4.id],
            optionsPourExport,
          );

        // Then
        expect(result).toEqual([chantier1.id, chantier2.id]);
      }),
    );

    it(
      "quand on a l'option estBarometre est a false et territorialisation à ['regionale', 'departementale'], doit remonter les chantiers ids contenant les chantiers territorialise",
      createIntegrationTest(async () => {
        // Given
        const chantier1 = await fixtures.chantierIdentite({
          nom: "Chantier 001",
          est_barometre: true,
          est_territorialise: true,
          mailles_applicables: ["REG", "DEPT"],
        });
        const chantier2 = await fixtures.chantierIdentite({
          nom: "Chantier 002",
          est_barometre: true,
          est_territorialise: false,
          mailles_applicables: ["NAT"],
        });
        const chantier3 = await fixtures.chantierIdentite({
          nom: "Chantier 003",
          est_barometre: false,
          est_territorialise: true,
          mailles_applicables: ["REG", "DEPT"],
        });
        const chantier4 = await fixtures.chantierIdentite({
          nom: "Chantier 004",
          est_barometre: false,
          est_territorialise: false,
          mailles_applicables: ["NAT"],
        });

        const optionsPourExport: OptionsExport = {
          estBarometre: false,
          territorialisation: ["regionale", "departementale"],
          perimetreIds: [],
          listeChantierId: [],
          listeMeteos: [],
          listeStatuts: [],
          listeOptionsExport: [],
          territoireCode: undefined,
          estEnAlerteTauxAvancementNonCalculé: false,
          estEnAlerteÉcart: false,
          estEnAlerteBaisse: false,
          estEnAlerteAbscenceTauxAvancementDepartemental: false,
          estEnAlerteMétéoNonRenseignée: false,
          estEnAlertePossedePropositionsValeurAvancement: false,
        };

        // When
        const result =
          await prismaChantierRepository.récupérerChantierIdsEnLectureOrdonnésParNomAvecOptions(
            [chantier1.id, chantier2.id, chantier3.id, chantier4.id],
            optionsPourExport,
          );

        // Then
        expect(result).toEqual([chantier1.id, chantier3.id]);
      }),
    );

    it(
      "quand on a l'option listeStatuts est définie, doit remonter les chantiers ids des chantiers avec les statuts demandés",
      createIntegrationTest(async () => {
        // Given
        const chantier1 = await fixtures.chantierIdentite({
          nom: "Chantier 001",
          est_barometre: true,
          est_territorialise: true,
          statut: "PUBLIE",
        });
        const chantier2 = await fixtures.chantierIdentite({
          nom: "Chantier 002",
          est_barometre: true,
          est_territorialise: false,
          statut: "PUBLIE",
        });
        const chantier3 = await fixtures.chantierIdentite({
          nom: "Chantier 003",
          est_barometre: false,
          est_territorialise: true,
          statut: "BROUILLON",
        });
        const chantier4 = await fixtures.chantierIdentite({
          nom: "Chantier 004",
          est_barometre: false,
          est_territorialise: false,
          statut: "ARCHIVE",
        });
        const chantier5 = await fixtures.chantierIdentite({
          nom: "Chantier 005",
          est_barometre: false,
          est_territorialise: false,
          statut: "SUPPRIME",
        });

        const optionsPourExport: OptionsExport = {
          estBarometre: false,
          territorialisation: [],
          perimetreIds: [],
          listeChantierId: [],
          listeMeteos: [],
          listeStatuts: ["PUBLIE", "BROUILLON"],
          listeOptionsExport: [],
          territoireCode: undefined,
          estEnAlerteTauxAvancementNonCalculé: false,
          estEnAlerteÉcart: false,
          estEnAlerteBaisse: false,
          estEnAlerteAbscenceTauxAvancementDepartemental: false,
          estEnAlerteMétéoNonRenseignée: false,
          estEnAlertePossedePropositionsValeurAvancement: false,
        };

        // When
        const result =
          await prismaChantierRepository.récupérerChantierIdsEnLectureOrdonnésParNomAvecOptions(
            [
              chantier1.id,
              chantier2.id,
              chantier3.id,
              chantier4.id,
              chantier5.id,
            ],
            optionsPourExport,
          );

        // Then
        expect(result).toEqual([chantier1.id, chantier2.id, chantier3.id]);
      }),
    );

    it(
      "quand on a l'option perimetreIds est définie, doit remonter les chantiers ids des chantiers avec les périmètres demandés",
      createIntegrationTest(async () => {
        // Given
        const chantier1 = await fixtures.chantierIdentite({
          nom: "Chantier 001",
          est_barometre: true,
          est_territorialise: true,
          statut: "PUBLIE",
          perimetre_ids: ["PER-01", "PER-02"],
        });
        const chantier2 = await fixtures.chantierIdentite({
          nom: "Chantier 002",
          est_barometre: true,
          est_territorialise: false,
          statut: "PUBLIE",
          perimetre_ids: ["PER-01"],
        });
        const chantier3 = await fixtures.chantierIdentite({
          nom: "Chantier 003",
          est_barometre: false,
          est_territorialise: true,
          statut: "BROUILLON",
          perimetre_ids: ["PER-02"],
        });
        const chantier4 = await fixtures.chantierIdentite({
          nom: "Chantier 004",
          est_barometre: false,
          est_territorialise: false,
          statut: "ARCHIVE",
          perimetre_ids: ["PER-03"],
        });
        const chantier5 = await fixtures.chantierIdentite({
          nom: "Chantier 005",
          est_barometre: false,
          est_territorialise: false,
          statut: "SUPPRIME",
          perimetre_ids: ["PER-01", "PER-03"],
        });

        const optionsPourExport: OptionsExport = {
          estBarometre: false,
          territorialisation: [],
          perimetreIds: ["PER-01", "PER-02"],
          listeChantierId: [],
          listeMeteos: [],
          listeStatuts: [],
          listeOptionsExport: [],
          territoireCode: undefined,
          estEnAlerteTauxAvancementNonCalculé: false,
          estEnAlerteÉcart: false,
          estEnAlerteBaisse: false,
          estEnAlerteAbscenceTauxAvancementDepartemental: false,
          estEnAlerteMétéoNonRenseignée: false,
          estEnAlertePossedePropositionsValeurAvancement: false,
        };

        // When
        const result =
          await prismaChantierRepository.récupérerChantierIdsEnLectureOrdonnésParNomAvecOptions(
            [
              chantier1.id,
              chantier2.id,
              chantier3.id,
              chantier4.id,
              chantier5.id,
            ],
            optionsPourExport,
          );

        // Then
        expect(result).toEqual([
          chantier1.id,
          chantier2.id,
          chantier3.id,
          chantier5.id,
        ]);
      }),
    );

    it(
      "quand on a l'option listeChantierId est définie, doit remonter les chantiers ids des chantiers avec les ids de chantier demandés",
      createIntegrationTest(async () => {
        // Given
        const chantier1 = await fixtures.chantierIdentite({
          nom: "Chantier 001",
          est_barometre: true,
          est_territorialise: true,
          statut: "PUBLIE",
          perimetre_ids: ["PER-01", "PER-02"],
        });
        const chantier2 = await fixtures.chantierIdentite({
          nom: "Chantier 002",
          est_barometre: true,
          est_territorialise: false,
          statut: "PUBLIE",
          perimetre_ids: ["PER-01"],
        });
        const chantier3 = await fixtures.chantierIdentite({
          nom: "Chantier 003",
          est_barometre: false,
          est_territorialise: true,
          statut: "BROUILLON",
          perimetre_ids: ["PER-02"],
        });
        const chantier4 = await fixtures.chantierIdentite({
          nom: "Chantier 004",
          est_barometre: false,
          est_territorialise: false,
          statut: "ARCHIVE",
          perimetre_ids: ["PER-03"],
        });
        const chantier5 = await fixtures.chantierIdentite({
          nom: "Chantier 005",
          est_barometre: false,
          est_territorialise: false,
          statut: "SUPPRIME",
          perimetre_ids: ["PER-01", "PER-03"],
        });

        const optionsPourExport: OptionsExport = {
          estBarometre: false,
          territorialisation: [],
          perimetreIds: [],
          listeChantierId: [chantier2.id, chantier3.id, chantier5.id],
          listeMeteos: [chantier2.id, chantier3.id, chantier5.id],
          listeStatuts: [],
          listeOptionsExport: [],
          territoireCode: undefined,
          estEnAlerteTauxAvancementNonCalculé: false,
          estEnAlerteÉcart: false,
          estEnAlerteBaisse: false,
          estEnAlerteAbscenceTauxAvancementDepartemental: false,
          estEnAlerteMétéoNonRenseignée: false,
          estEnAlertePossedePropositionsValeurAvancement: false,
        };

        // When
        const result =
          await prismaChantierRepository.récupérerChantierIdsEnLectureOrdonnésParNomAvecOptions(
            [
              chantier1.id,
              chantier2.id,
              chantier3.id,
              chantier4.id,
              chantier5.id,
            ],
            optionsPourExport,
          );

        // Then
        expect(result).toEqual([chantier2.id, chantier3.id, chantier5.id]);
      }),
    );
  });

  describe("#récupérerLesEntréesDeTousLesChantiersHabilités", () => {
    it(
      "quand on est profil territoriale et que les filtres sont laissés par défault, doit remonter les chantiers demandés",
      createIntegrationTest(async () => {
        // Given
        const territoiresLectureIds = ["DEPT-87", "DEPT-88", "REG-01"];

        const filtres: FiltreQueryParams = {
          perimetres: [],
          axes: [],
          statut: [],
          meteos: [],
          territorialisation: [],
          estBarometre: false,
          valeurDeLaRecherche: "",
        };

        const profil = ProfilEnum.COORDINATEUR_DEPARTEMENT;

        const chantier1 = await fixtures.chantierIdentite({
          nom: "Chantier 001",
          ministeres: ["1009"],
          ministeres_acronymes: ["MINA"],
          est_barometre: true,
          est_territorialise: true,
        });
        const chantier3 = await fixtures.chantierIdentite({
          nom: "Chantier 003",
          ministeres: ["1009"],
          ministeres_acronymes: ["MINA"],
          est_barometre: false,
          est_territorialise: true,
        });
        const chantier2 = await fixtures.chantierIdentite({
          nom: "Chantier 002",
          ministeres: ["1009"],
          ministeres_acronymes: ["MINA"],
          est_barometre: true,
          est_territorialise: false,
        });
        const chantier4 = await fixtures.chantierIdentite({
          nom: "Chantier 004",
          ministeres: ["1009"],
          ministeres_acronymes: ["MINA"],
          est_barometre: false,
          est_territorialise: false,
        });
        await fixtures.chantierTerritoire({
          id: chantier1.id,
          zone_id: "D87",
          maille: "DEPT",
          code_insee: "87",
          meteo: "SOLEIL",
          territoire_code: "DEPT-87",
          est_applicable: true,
          taux_avancement_mandat: 5,
        });
        await fixtures.chantierTerritoire({
          id: chantier1.id,
          zone_id: "D88",
          maille: "DEPT",
          code_insee: "88",
          meteo: "SOLEIL",
          territoire_code: "DEPT-88",
          est_applicable: true,
          taux_avancement_mandat: 2,
        });
        await fixtures.chantierTerritoire({
          id: chantier2.id,
          zone_id: "D88",
          maille: "DEPT",
          code_insee: "88",
          meteo: "COUVERT",
          territoire_code: "DEPT-88",
          est_applicable: true,
          taux_avancement_mandat: 10,
        });
        await fixtures.chantierTerritoire({
          id: chantier3.id,
          zone_id: "FRANCE",
          maille: "NAT",
          code_insee: "FR",
          meteo: "COUVERT",
          territoire_code: "NAT-FR",
          est_applicable: true,
          taux_avancement_mandat: 15,
        });
        await fixtures.chantierTerritoire({
          id: chantier4.id,
          zone_id: "D87",
          maille: "DEPT",
          code_insee: "87",
          meteo: "NON_RENSEIGNEE",
          territoire_code: "DEPT-87",
          est_applicable: true,
          taux_avancement_mandat: 20,
        });

        const chantiersLectureIds = [chantier1.id, chantier2.id, chantier4.id];

        const jalon = 2024;

        // When
        const result =
          await prismaChantierRepository.récupérerLesEntréesDeTousLesChantiersHabilités(
            chantiersLectureIds,
            territoiresLectureIds,
            profil,
            filtres,
            "DEPT-87",
            [jalon],
          );

        // Then
        expect(result).toMatchObject(
          [
            {
              id: chantier1.id,
              nom: "Chantier 001",
              chantier_territoire: [
                { territoire_code: "DEPT-87", taux_avancement_mandat: 5 },
                { territoire_code: "DEPT-88", taux_avancement_mandat: 2 },
              ],
            },
            {
              id: chantier2.id,
              nom: "Chantier 002",
              chantier_territoire: [
                { territoire_code: "DEPT-88", taux_avancement_mandat: 10 },
              ],
            },
            {
              id: chantier4.id,
              nom: "Chantier 004",
              chantier_territoire: [
                { territoire_code: "DEPT-87", taux_avancement_mandat: 20 },
              ],
            },
          ].sort((gauche, droite) => gauche.id.localeCompare(droite.id)),
        );
        expect(result).not.toMatchObject([
          {
            territoire_code: "NAT-FR",
            taux_avancement_mandat: 20,
            chantier_identite: { id: chantier3.id },
          },
        ]);
      }),
    );

    it(
      "quand on n'est pas un profil territoriale et que les filtres sont laissés par défault, doit remonter les chantiers demandés avec la maille nationale en plus",
      createIntegrationTest(async () => {
        // Given
        const territoiresLectureIds = ["DEPT-87", "DEPT-88", "REG-01"];

        const filtres: FiltreQueryParams = {
          perimetres: [],
          axes: [],
          statut: [],
          meteos: [],
          territorialisation: [],
          estBarometre: false,
          valeurDeLaRecherche: "",
        };

        const profil = ProfilEnum.DITP_ADMIN;

        const chantier1 = await fixtures.chantierIdentite({
          nom: "Chantier 001",
          ministeres: ["1009"],
          ministeres_acronymes: ["MINA"],
          est_barometre: true,
          est_territorialise: true,
        });
        const chantier2 = await fixtures.chantierIdentite({
          nom: "Chantier 002",
          ministeres: ["1009"],
          ministeres_acronymes: ["MINA"],
          est_barometre: true,
          est_territorialise: false,
        });
        const chantier3 = await fixtures.chantierIdentite({
          nom: "Chantier 003",
          ministeres: ["1009"],
          ministeres_acronymes: ["MINA"],
          est_barometre: false,
          est_territorialise: true,
        });
        const chantier4 = await fixtures.chantierIdentite({
          nom: "Chantier 004",
          ministeres: ["1009"],
          ministeres_acronymes: ["MINA"],
          est_barometre: false,
          est_territorialise: false,
        });
        await fixtures.chantierTerritoire({
          id: chantier1.id,
          zone_id: "D87",
          maille: "DEPT",
          code_insee: "87",
          meteo: "SOLEIL",
          territoire_code: "DEPT-87",
          taux_avancement_mandat: 2,
          est_applicable: true,
        });
        await fixtures.chantierTerritoire({
          id: chantier3.id,
          zone_id: "FRANCE",
          maille: "NAT",
          code_insee: "FR",
          meteo: "COUVERT",
          territoire_code: "NAT-FR",
          taux_avancement_mandat: 4,
          est_applicable: true,
        });
        await fixtures.chantierTerritoire({
          id: chantier2.id,
          zone_id: "D88",
          maille: "DEPT",
          code_insee: "88",
          meteo: "COUVERT",
          territoire_code: "DEPT-88",
          taux_avancement_mandat: 3,
          est_applicable: true,
        });
        await fixtures.chantierTerritoire({
          id: chantier4.id,
          zone_id: "D87",
          maille: "DEPT",
          code_insee: "87",
          meteo: "NON_RENSEIGNEE",
          territoire_code: "DEPT-87",
          taux_avancement_mandat: 5,
          est_applicable: true,
        });

        const chantiersLectureIds = [
          chantier1.id,
          chantier2.id,
          chantier3.id,
          chantier4.id,
        ];

        const jalon = 2024;

        // When
        const result =
          await prismaChantierRepository.récupérerLesEntréesDeTousLesChantiersHabilités(
            chantiersLectureIds,
            territoiresLectureIds,
            profil,
            filtres,
            "DEPT-87",
            [jalon],
          );

        // Then
        expect(result).toMatchObject(
          [
            {
              id: chantier1.id,
              nom: "Chantier 001",
              chantier_territoire: [
                { territoire_code: "DEPT-87", taux_avancement_mandat: 2 },
              ],
            },
            {
              id: chantier2.id,
              nom: "Chantier 002",
              chantier_territoire: [
                { territoire_code: "DEPT-88", taux_avancement_mandat: 3 },
              ],
            },
            {
              id: chantier3.id,
              nom: "Chantier 003",
              chantier_territoire: [
                { territoire_code: "NAT-FR", taux_avancement_mandat: 4 },
              ],
            },
            {
              id: chantier4.id,
              nom: "Chantier 004",
              chantier_territoire: [
                { territoire_code: "DEPT-87", taux_avancement_mandat: 5 },
              ],
            },
          ].sort((gauche, droite) => gauche.id.localeCompare(droite.id)),
        );
      }),
    );

    describe("filtres", () => {
      it(
        "quand on est profil territoriale et que le filtres perimetres est defini, doit remonter les chantiers demandés",
        createIntegrationTest(async () => {
          // Given
          const territoiresLectureIds = ["DEPT-87", "DEPT-88", "REG-01"];

          const filtres: FiltreQueryParams = {
            perimetres: ["PER-01", "PER-02"],
            axes: [],
            meteos: [],
            statut: [],
            territorialisation: [],
            estBarometre: false,
            valeurDeLaRecherche: "",
          };

          const profil = ProfilEnum.COORDINATEUR_DEPARTEMENT;

          const chantier1 = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: true,
            perimetre_ids: ["PER-01", "PER-02"],
          });
          const chantier2 = await fixtures.chantierIdentite({
            nom: "Chantier 002",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: false,
            perimetre_ids: ["PER-03", "PER-04"],
          });
          const chantier3 = await fixtures.chantierIdentite({
            nom: "Chantier 003",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: false,
            est_territorialise: true,
            perimetre_ids: ["PER-01", "PER-03"],
          });
          await fixtures.chantierTerritoire({
            id: chantier1.id,
            zone_id: "D87",
            maille: "DEPT",
            code_insee: "87",
            meteo: "SOLEIL",
            territoire_code: "DEPT-87",
            taux_avancement_mandat: 2,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier2.id,
            zone_id: "D88",
            maille: "DEPT",
            code_insee: "88",
            meteo: "COUVERT",
            territoire_code: "DEPT-88",
            taux_avancement_mandat: 3,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier3.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 4,
            est_applicable: true,
          });

          const chantiersLectureIds = [
            chantier1.id,
            chantier2.id,
            chantier3.id,
            randomUUID(),
          ];

          const jalon = 2024;

          // When
          const result =
            await prismaChantierRepository.récupérerLesEntréesDeTousLesChantiersHabilités(
              chantiersLectureIds,
              territoiresLectureIds,
              profil,
              filtres,
              "DEPT-87",
              [jalon],
            );

          // Then
          expect(result).toMatchObject(
            [
              {
                id: chantier1.id,
                nom: "Chantier 001",
                chantier_territoire: [
                  { territoire_code: "DEPT-87", taux_avancement_mandat: 2 },
                ],
              },
              {
                id: chantier3.id,
                nom: "Chantier 003",
                chantier_territoire: [
                  { territoire_code: "REG-01", taux_avancement_mandat: 4 },
                ],
              },
            ].sort((gauche, droite) => gauche.id.localeCompare(droite.id)),
          );
        }),
      );

      it(
        "quand on est profil territoriale et que le filtres statut est defini, doit remonter les chantiers demandés",
        createIntegrationTest(async () => {
          // Given
          const territoiresLectureIds = ["DEPT-87", "DEPT-88", "REG-01"];

          const filtres: FiltreQueryParams = {
            perimetres: [],
            axes: [],
            meteos: [],
            statut: ["PUBLIE", "BROUILLON"],
            territorialisation: [],
            estBarometre: false,
            valeurDeLaRecherche: "",
          };

          const profil = ProfilEnum.COORDINATEUR_DEPARTEMENT;

          const chantier1 = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: true,
            statut: "PUBLIE",
          });
          const chantier2 = await fixtures.chantierIdentite({
            nom: "Chantier 002",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: false,
            statut: "BROUILLON",
          });
          const chantier3 = await fixtures.chantierIdentite({
            nom: "Chantier 003",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: false,
            est_territorialise: true,
            statut: "ARCHIVE",
          });
          await fixtures.chantierTerritoire({
            id: chantier1.id,
            zone_id: "D87",
            maille: "DEPT",
            code_insee: "87",
            meteo: "SOLEIL",
            territoire_code: "DEPT-87",
            taux_avancement_mandat: 2,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier2.id,
            zone_id: "D88",
            maille: "DEPT",
            code_insee: "88",
            meteo: "COUVERT",
            territoire_code: "DEPT-88",
            taux_avancement_mandat: 3,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier3.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 4,
            est_applicable: true,
          });

          const chantiersLectureIds = [
            chantier1.id,
            chantier2.id,
            chantier3.id,
            randomUUID(),
          ];

          const jalon = 2024;

          // When
          const result =
            await prismaChantierRepository.récupérerLesEntréesDeTousLesChantiersHabilités(
              chantiersLectureIds,
              territoiresLectureIds,
              profil,
              filtres,
              "DEPT-87",
              [jalon],
            );

          // Then
          expect(result).toMatchObject(
            [
              {
                id: chantier1.id,
                nom: "Chantier 001",
                chantier_territoire: [
                  { territoire_code: "DEPT-87", taux_avancement_mandat: 2 },
                ],
              },
              {
                id: chantier2.id,
                nom: "Chantier 002",
                chantier_territoire: [
                  { territoire_code: "DEPT-88", taux_avancement_mandat: 3 },
                ],
              },
            ].sort((gauche, droite) => gauche.id.localeCompare(droite.id)),
          );
        }),
      );

      it(
        "quand on est profil territoriale et que le filtres meteos est defini, doit remonter les chantiers demandés",
        createIntegrationTest(async () => {
          // Given
          const territoiresLectureIds = ["DEPT-87", "DEPT-88", "REG-01"];

          const filtres: FiltreQueryParams = {
            perimetres: [],
            axes: [],
            meteos: ["SOLEIL"],
            statut: [],
            territorialisation: [],
            estBarometre: false,
            valeurDeLaRecherche: "",
          };

          const profil = ProfilEnum.COORDINATEUR_DEPARTEMENT;

          const chantier1 = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          const chantier2 = await fixtures.chantierIdentite({
            nom: "Chantier 002",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          const chantier3 = await fixtures.chantierIdentite({
            nom: "Chantier 003",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
          });
          await fixtures.chantierTerritoire({
            id: chantier1.id,
            zone_id: "D87",
            maille: "DEPT",
            code_insee: "87",
            meteo: "SOLEIL",
            territoire_code: "DEPT-87",
            taux_avancement_mandat: 2,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier2.id,
            zone_id: "D87",
            maille: "DEPT",
            code_insee: "87",
            meteo: "COUVERT",
            territoire_code: "DEPT-87",
            taux_avancement_mandat: 3,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier2.id,
            zone_id: "D88",
            maille: "DEPT",
            code_insee: "88",
            meteo: "COUVERT",
            territoire_code: "DEPT-88",
            taux_avancement_mandat: 3,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier3.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 4,
            est_applicable: true,
          });

          const chantiersLectureIds = [
            chantier1.id,
            chantier2.id,
            chantier3.id,
            randomUUID(),
          ];

          const jalon = 2024;

          // When
          const result =
            await prismaChantierRepository.récupérerLesEntréesDeTousLesChantiersHabilités(
              chantiersLectureIds,
              territoiresLectureIds,
              profil,
              filtres,
              "DEPT-87",
              [jalon],
            );

          // Then
          expect(result).toMatchObject(
            [
              {
                id: chantier1.id,
                nom: "Chantier 001",
                chantier_territoire: [
                  { territoire_code: "DEPT-87", taux_avancement_mandat: 2 },
                ],
              },
            ].sort((gauche, droite) => gauche.id.localeCompare(droite.id)),
          );
        }),
      );

      it(
        "quand on est profil territoriale et que le filtres axes est defini, doit remonter les chantiers demandés",
        createIntegrationTest(async () => {
          // Given
          const territoiresLectureIds = ["DEPT-87", "DEPT-88", "REG-01"];

          const filtres: FiltreQueryParams = {
            perimetres: [],
            axes: ["axe 1", "axe 2"],
            meteos: [],
            territorialisation: [],
            estBarometre: false,
            valeurDeLaRecherche: "",
            statut: [],
          };

          const profil = ProfilEnum.COORDINATEUR_DEPARTEMENT;

          const chantier1 = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: true,
            axe: "axe 3",
          });
          const chantier2 = await fixtures.chantierIdentite({
            nom: "Chantier 002",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: false,
            axe: "axe 2",
          });
          const chantier3 = await fixtures.chantierIdentite({
            nom: "Chantier 003",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: false,
            est_territorialise: true,
            axe: "axe 1",
          });
          await fixtures.chantierTerritoire({
            id: chantier1.id,
            zone_id: "D87",
            maille: "DEPT",
            code_insee: "87",
            meteo: "SOLEIL",
            territoire_code: "DEPT-87",
            taux_avancement_mandat: 2,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier2.id,
            zone_id: "D88",
            maille: "DEPT",
            code_insee: "88",
            meteo: "COUVERT",
            territoire_code: "DEPT-88",
            taux_avancement_mandat: 3,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier3.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 4,
            est_applicable: true,
          });

          const chantiersLectureIds = [
            chantier1.id,
            chantier2.id,
            chantier3.id,
            randomUUID(),
          ];

          const jalon = 2024;

          // When
          const result =
            await prismaChantierRepository.récupérerLesEntréesDeTousLesChantiersHabilités(
              chantiersLectureIds,
              territoiresLectureIds,
              profil,
              filtres,
              "DEPT-87",
              [jalon],
            );

          // Then
          expect(result).toMatchObject(
            [
              {
                id: chantier2.id,
                nom: "Chantier 002",
                chantier_territoire: [
                  { territoire_code: "DEPT-88", taux_avancement_mandat: 3 },
                ],
              },
              {
                id: chantier3.id,
                nom: "Chantier 003",
                chantier_territoire: [
                  { territoire_code: "REG-01", taux_avancement_mandat: 4 },
                ],
              },
            ].sort((gauche, droite) => gauche.id.localeCompare(droite.id)),
          );
        }),
      );

      it(
        "quand on est profil territoriale et que le filtres est barometre et territorialisation est defini en regionale et departementale, doit remonter les chantiers demandés",
        createIntegrationTest(async () => {
          // Given
          const territoiresLectureIds = ["DEPT-87", "DEPT-88", "REG-01"];

          const filtres: FiltreQueryParams = {
            perimetres: [],
            axes: [],
            meteos: [],
            statut: [],
            territorialisation: ["regionale", "departementale"],
            estBarometre: true,
            valeurDeLaRecherche: "",
          };

          const profil = ProfilEnum.COORDINATEUR_DEPARTEMENT;

          const chantier1 = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: true,
            mailles_applicables: ["REG", "DEPT"],
          });
          const chantier2 = await fixtures.chantierIdentite({
            nom: "Chantier 002",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: false,
            mailles_applicables: ["NAT"],
          });
          const chantier3 = await fixtures.chantierIdentite({
            nom: "Chantier 003",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: false,
            est_territorialise: true,
            mailles_applicables: ["REG", "DEPT"],
          });
          const chantier4 = await fixtures.chantierIdentite({
            nom: "Chantier 004",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: false,
            est_territorialise: false,
            mailles_applicables: ["NAT"],
          });
          await fixtures.chantierTerritoire({
            id: chantier1.id,
            zone_id: "D87",
            maille: "DEPT",
            code_insee: "87",
            meteo: "SOLEIL",
            territoire_code: "DEPT-87",
            taux_avancement_mandat: 2,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier2.id,
            zone_id: "D88",
            maille: "DEPT",
            code_insee: "88",
            meteo: "COUVERT",
            territoire_code: "DEPT-88",
            taux_avancement_mandat: 3,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier3.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 4,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier4.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 5,
            est_applicable: true,
          });

          const chantiersLectureIds = [
            chantier1.id,
            chantier2.id,
            chantier3.id,
            chantier4.id,
          ];

          const jalon = 2024;

          // When
          const result =
            await prismaChantierRepository.récupérerLesEntréesDeTousLesChantiersHabilités(
              chantiersLectureIds,
              territoiresLectureIds,
              profil,
              filtres,
              "DEPT-87",
              [jalon],
            );

          // Then
          expect(result).toMatchObject(
            [
              {
                id: chantier1.id,
                nom: "Chantier 001",
                chantier_territoire: [
                  { territoire_code: "DEPT-87", taux_avancement_mandat: 2 },
                ],
              },
            ].sort((gauche, droite) => gauche.id.localeCompare(droite.id)),
          );
        }),
      );

      it(
        "quand on est profil territoriale et que le filtres est barometre est defini, doit remonter les chantiers demandés",
        createIntegrationTest(async () => {
          // Given
          const territoiresLectureIds = ["DEPT-87", "DEPT-88", "REG-01"];

          const filtres: FiltreQueryParams = {
            perimetres: [],
            axes: [],
            meteos: [],
            statut: [],
            territorialisation: [],
            estBarometre: true,
            valeurDeLaRecherche: "",
          };

          const profil = ProfilEnum.COORDINATEUR_DEPARTEMENT;

          const chantier1 = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: true,
          });
          const chantier2 = await fixtures.chantierIdentite({
            nom: "Chantier 002",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: false,
          });
          const chantier3 = await fixtures.chantierIdentite({
            nom: "Chantier 003",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: false,
            est_territorialise: true,
          });
          const chantier4 = await fixtures.chantierIdentite({
            nom: "Chantier 004",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: false,
            est_territorialise: false,
          });
          await fixtures.chantierTerritoire({
            id: chantier1.id,
            zone_id: "D87",
            maille: "DEPT",
            code_insee: "87",
            meteo: "SOLEIL",
            territoire_code: "DEPT-87",
            taux_avancement_mandat: 2,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier2.id,
            zone_id: "D88",
            maille: "DEPT",
            code_insee: "88",
            meteo: "COUVERT",
            territoire_code: "DEPT-88",
            taux_avancement_mandat: 3,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier3.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 4,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier4.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 5,
            est_applicable: true,
          });

          const chantiersLectureIds = [
            chantier1.id,
            chantier2.id,
            chantier3.id,
            chantier4.id,
          ];

          const jalon = 2024;

          // When
          const result =
            await prismaChantierRepository.récupérerLesEntréesDeTousLesChantiersHabilités(
              chantiersLectureIds,
              territoiresLectureIds,
              profil,
              filtres,
              "DEPT-87",
              [jalon],
            );

          // Then
          expect(result).toMatchObject(
            [
              {
                id: chantier1.id,
                nom: "Chantier 001",
                chantier_territoire: [
                  { territoire_code: "DEPT-87", taux_avancement_mandat: 2 },
                ],
              },
              {
                id: chantier2.id,
                nom: "Chantier 002",
                chantier_territoire: [
                  { territoire_code: "DEPT-88", taux_avancement_mandat: 3 },
                ],
              },
            ].sort((gauche, droite) => gauche.id.localeCompare(droite.id)),
          );
        }),
      );

      it(
        "quand on est profil territoriale et que le filtres est territorialise est defini, doit remonter les chantiers demandés",
        createIntegrationTest(async () => {
          // Given
          const territoiresLectureIds = ["DEPT-87", "DEPT-88", "REG-01"];

          const filtres: FiltreQueryParams = {
            perimetres: [],
            axes: [],
            meteos: [],
            statut: [],
            territorialisation: ["regionale", "departementale"],
            estBarometre: false,
            valeurDeLaRecherche: "",
          };

          const profil = ProfilEnum.COORDINATEUR_DEPARTEMENT;

          const chantier1 = await fixtures.chantierIdentite({
            nom: "Chantier 001",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: true,
            mailles_applicables: ["REG", "DEPT"],
          });
          const chantier2 = await fixtures.chantierIdentite({
            nom: "Chantier 002",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: false,
            mailles_applicables: ["NAT"],
          });
          const chantier3 = await fixtures.chantierIdentite({
            nom: "Chantier 003",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: false,
            est_territorialise: true,
            mailles_applicables: ["REG", "DEPT"],
          });
          const chantier4 = await fixtures.chantierIdentite({
            nom: "Chantier 004",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: false,
            est_territorialise: false,
            mailles_applicables: ["NAT"],
          });
          await fixtures.chantierTerritoire({
            id: chantier1.id,
            zone_id: "D87",
            maille: "DEPT",
            code_insee: "87",
            meteo: "SOLEIL",
            territoire_code: "DEPT-87",
            taux_avancement_mandat: 2,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier2.id,
            zone_id: "D88",
            maille: "DEPT",
            code_insee: "88",
            meteo: "COUVERT",
            territoire_code: "DEPT-88",
            taux_avancement_mandat: 3,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier3.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 4,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier4.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 5,
            est_applicable: true,
          });

          const chantiersLectureIds = [
            chantier1.id,
            chantier2.id,
            chantier3.id,
            chantier4.id,
          ];

          const jalon = 2024;

          // When
          const result =
            await prismaChantierRepository.récupérerLesEntréesDeTousLesChantiersHabilités(
              chantiersLectureIds,
              territoiresLectureIds,
              profil,
              filtres,
              "DEPT-87",
              [jalon],
            );

          // Then
          expect(result).toMatchObject(
            [
              {
                id: chantier1.id,
                nom: "Chantier 001",
                chantier_territoire: [
                  { territoire_code: "DEPT-87", taux_avancement_mandat: 2 },
                ],
              },
              {
                id: chantier3.id,
                nom: "Chantier 003",
                chantier_territoire: [
                  { territoire_code: "REG-01", taux_avancement_mandat: 4 },
                ],
              },
            ].sort((gauche, droite) => gauche.id.localeCompare(droite.id)),
          );
        }),
      );

      it(
        "quand on est profil territoriale et que le filtres valeur de recherche est defini, doit remonter les chantiers demandés",
        createIntegrationTest(async () => {
          // Given
          const territoiresLectureIds = ["DEPT-87", "DEPT-88", "REG-01"];

          const filtres: FiltreQueryParams = {
            perimetres: [],
            axes: [],
            meteos: [],
            statut: [],
            territorialisation: [],
            estBarometre: false,
            valeurDeLaRecherche: "maValeur recherche",
          };

          const profil = ProfilEnum.COORDINATEUR_DEPARTEMENT;

          const chantier1 = await fixtures.chantierIdentite({
            nom: "Chantier 001 ajout texte pour valeur de recherche",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: true,
          });
          const chantier2 = await fixtures.chantierIdentite({
            nom: "Chantier maValeur recherche 002 ajout texte pour valeur de recherche",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: true,
            est_territorialise: false,
          });
          const chantier3 = await fixtures.chantierIdentite({
            nom: "Chantier maValeur recherche 003 ajout texte pour valeur de recherche",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: false,
            est_territorialise: true,
          });
          const chantier4 = await fixtures.chantierIdentite({
            nom: "Chantier 004 ajout texte pour valeur de recherche",
            ministeres: ["1009"],
            ministeres_acronymes: ["MINA"],
            est_barometre: false,
            est_territorialise: false,
          });
          await fixtures.chantierTerritoire({
            id: chantier1.id,
            zone_id: "D87",
            maille: "DEPT",
            code_insee: "87",
            meteo: "SOLEIL",
            territoire_code: "DEPT-87",
            taux_avancement_mandat: 2,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier2.id,
            zone_id: "D88",
            maille: "DEPT",
            code_insee: "88",
            meteo: "COUVERT",
            territoire_code: "DEPT-88",
            taux_avancement_mandat: 3,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier3.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 4,
            est_applicable: true,
          });
          await fixtures.chantierTerritoire({
            id: chantier4.id,
            zone_id: "R01",
            maille: "REG",
            code_insee: "01",
            meteo: "COUVERT",
            territoire_code: "REG-01",
            taux_avancement_mandat: 5,
            est_applicable: true,
          });

          const chantiersLectureIds = [
            chantier1.id,
            chantier2.id,
            chantier3.id,
            chantier4.id,
          ];

          const jalon = 2024;

          // When
          const result =
            await prismaChantierRepository.récupérerLesEntréesDeTousLesChantiersHabilités(
              chantiersLectureIds,
              territoiresLectureIds,
              profil,
              filtres,
              "DEPT-87",
              [jalon],
            );

          // Then
          expect(result).toMatchObject(
            [
              {
                id: chantier2.id,
                nom: "Chantier maValeur recherche 002 ajout texte pour valeur de recherche",
                chantier_territoire: [
                  { territoire_code: "DEPT-88", taux_avancement_mandat: 3 },
                ],
              },
              {
                id: chantier3.id,
                nom: "Chantier maValeur recherche 003 ajout texte pour valeur de recherche",
                chantier_territoire: [
                  { territoire_code: "REG-01", taux_avancement_mandat: 4 },
                ],
              },
            ].sort((gauche, droite) => gauche.id.localeCompare(droite.id)),
          );
        }),
      );
    });
  });

  describe("#modifierMeteo", () => {
    it(
      "doit mettre à jour la météo appartenant au chantier territoire",
      createIntegrationTest(async () => {
        // Given
        const prisma = getPrisma();

        const chantier1 = await fixtures.chantierIdentite();
        const chantier2 = await fixtures.chantierIdentite();
        await fixtures.chantierTerritoire({
          id: chantier1.id,
          territoire_code: "DEPT-87",
          zone_id: "D87",
          maille: "DEPT",
          code_insee: "87",
          meteo: "SOLEIL",
        });
        await fixtures.chantierTerritoire({
          id: chantier1.id,
          territoire_code: "DEPT-88",
          zone_id: "D88",
          maille: "DEPT",
          code_insee: "88",
          meteo: "COUVERT",
        });
        await fixtures.chantierTerritoire({
          id: chantier2.id,
          territoire_code: "DEPT-87",
          zone_id: "D87",
          maille: "DEPT",
          code_insee: "87",
          meteo: "NON_RENSEIGNEE",
        });

        // When
        await prismaChantierRepository.modifierMeteo(
          chantier1.id,
          "DEPT-87",
          "NUAGE",
        );

        // Then
        const chantier01Dept87 = await prisma.chantier_territoire.findUnique({
          where: {
            id_territoire_code: {
              id: chantier1.id,
              territoire_code: "DEPT-87",
            },
          },
        });
        const chantier01Dept88 = await prisma.chantier_territoire.findUnique({
          where: {
            id_territoire_code: {
              id: chantier1.id,
              territoire_code: "DEPT-88",
            },
          },
        });
        const chantier02Dept87 = await prisma.chantier_territoire.findUnique({
          where: {
            id_territoire_code: {
              id: chantier2.id,
              territoire_code: "DEPT-87",
            },
          },
        });
        expect(chantier01Dept87!.meteo).toStrictEqual("NUAGE");
        expect(chantier01Dept88!.meteo).toStrictEqual("COUVERT");
        expect(chantier02Dept87!.meteo).toStrictEqual("NON_RENSEIGNEE");
      }),
    );
  });
  describe("#listChantiersHabilitesByTerritoire", () => {
    const filtresParDefaut: FiltreQueryParams = {
      perimetres: [],
      axes: [],
      statut: [],
      meteos: [],
      territorialisation: [],
      estBarometre: false,
      valeurDeLaRecherche: "",
    };

    const tousLesTerritoires = [
      "NAT-FR",
      "REG-84",
      "REG-32",
      "DEPT-01",
      "DEPT-02",
      "DEPT-26",
    ];

    const mailleDuTerritoire = (territoireCode: string) =>
      territoireCode.startsWith("NAT")
        ? "NAT"
        : territoireCode.startsWith("REG")
          ? "REG"
          : "DEPT";

    const creerChantier = async (
      territoires: {
        territoire_code: string;
        nombre_propositions_valeur_actuelle?: number;
        est_applicable?: boolean;
      }[],
    ) => {
      const chantier = await fixtures.chantierIdentite({
        ministeres: ["1009"],
        ministeres_acronymes: ["MINA"],
      });
      for (const territoire of territoires) {
        await fixtures.chantierTerritoire({
          id: chantier.id,
          maille: mailleDuTerritoire(territoire.territoire_code),
          code_insee: territoire.territoire_code.split("-")[1],
          territoire_code: territoire.territoire_code,
          zone_id: territoire.territoire_code,
          nombre_propositions_valeur_actuelle:
            territoire.nombre_propositions_valeur_actuelle ?? 0,
          est_applicable: territoire.est_applicable ?? true,
        });
      }
      return chantier;
    };

    const lister = (
      chantierId: string,
      territoireCode: string,
      territoiresLectureIds = tousLesTerritoires,
    ) =>
      prismaChantierRepository
        .listChantiersHabilitesByTerritoire(
          [chantierId],
          territoiresLectureIds,
          ProfilEnum.DITP_ADMIN,
          filtresParDefaut,
          territoireCode,
          2026,
          2025,
        )
        .then((chantiers) =>
          chantiers.map((chantier) => ({
            id: chantier.id,
            territoires: chantier.chantier_territoire.map(
              (chantierTerritoire) => chantierTerritoire.territoire_code,
            ),
            aUnePropositionValeurAvancementDansUnTerritoireEnfant:
              chantier.aUnePropositionValeurAvancementDansUnTerritoireEnfant,
            aUnTauxAvancementDepartemental:
              chantier.aUnTauxAvancementDepartemental,
          })),
        );

    it(
      "ne ramène que la ligne du territoire demandé",
      createIntegrationTest(async () => {
        const chantier = await creerChantier([
          { territoire_code: "NAT-FR" },
          { territoire_code: "REG-84" },
          { territoire_code: "DEPT-01" },
        ]);

        const result = await lister(chantier.id, "DEPT-01");

        expect(result).toEqual([
          {
            id: chantier.id,
            territoires: ["DEPT-01"],
            aUnePropositionValeurAvancementDansUnTerritoireEnfant: false,
            aUnTauxAvancementDepartemental: false,
          },
        ]);
      }),
    );

    it(
      "au national, signale une proposition portée par un département visible",
      createIntegrationTest(async () => {
        const chantier = await creerChantier([
          { territoire_code: "NAT-FR" },
          {
            territoire_code: "DEPT-01",
            nombre_propositions_valeur_actuelle: 2,
          },
        ]);

        const result = await lister(chantier.id, "NAT-FR");

        expect(result).toEqual([
          expect.objectContaining({
            aUnePropositionValeurAvancementDansUnTerritoireEnfant: true,
          }),
        ]);
      }),
    );

    it(
      "au national, ignore une proposition portée par un département hors habilitation",
      createIntegrationTest(async () => {
        const chantier = await creerChantier([
          { territoire_code: "NAT-FR" },
          {
            territoire_code: "DEPT-01",
            nombre_propositions_valeur_actuelle: 2,
          },
        ]);

        const result = await lister(chantier.id, "NAT-FR", ["REG-84"]);

        expect(result).toEqual([
          expect.objectContaining({
            aUnePropositionValeurAvancementDansUnTerritoireEnfant: false,
          }),
        ]);
      }),
    );

    it(
      "en région, ne retient que les propositions de ses propres départements",
      createIntegrationTest(async () => {
        const chantier = await creerChantier([
          { territoire_code: "REG-84" },
          {
            territoire_code: "DEPT-02",
            nombre_propositions_valeur_actuelle: 1,
          },
        ]);

        const sansDepartementDeLaRegion = await lister(chantier.id, "REG-84");
        await fixtures.chantierTerritoire({
          id: chantier.id,
          maille: "DEPT",
          code_insee: "26",
          territoire_code: "DEPT-26",
          zone_id: "DEPT-26",
          nombre_propositions_valeur_actuelle: 3,
          est_applicable: true,
        });
        const avecDepartementDeLaRegion = await lister(chantier.id, "REG-84");

        expect([
          sansDepartementDeLaRegion[0]
            .aUnePropositionValeurAvancementDansUnTerritoireEnfant,
          avecDepartementDeLaRegion[0]
            .aUnePropositionValeurAvancementDansUnTerritoireEnfant,
        ]).toEqual([false, true]);
      }),
    );

    it(
      "considère le taux départemental présent quand aucun département n'est applicable",
      createIntegrationTest(async () => {
        const chantier = await creerChantier([
          { territoire_code: "NAT-FR" },
          { territoire_code: "DEPT-01", est_applicable: false },
        ]);

        const result = await lister(chantier.id, "NAT-FR");

        expect(result).toEqual([
          expect.objectContaining({ aUnTauxAvancementDepartemental: true }),
        ]);
      }),
    );

    it(
      "considère le taux départemental présent dès qu'un département en a un au jalon par défaut",
      createIntegrationTest(async () => {
        const chantier = await creerChantier([
          { territoire_code: "NAT-FR" },
          { territoire_code: "DEPT-01" },
          { territoire_code: "DEPT-02" },
        ]);
        // taux au jalon sélectionné (2026) seulement : ne compte pas
        await fixtures.chantierTerritoireJalon({
          id: chantier.id,
          territoire_code: "DEPT-02",
          code_insee: "02",
          maille: "DEPT",
          zone_id: "DEPT-02",
          jalon: 2026,
          taux_avancement: 40,
        });
        const sansTauxAuJalonParDefaut = await lister(chantier.id, "NAT-FR");
        await fixtures.chantierTerritoireJalon({
          id: chantier.id,
          territoire_code: "DEPT-01",
          code_insee: "01",
          maille: "DEPT",
          zone_id: "DEPT-01",
          jalon: 2025,
          taux_avancement: 30,
        });
        const avecTauxAuJalonParDefaut = await lister(chantier.id, "NAT-FR");

        expect([
          sansTauxAuJalonParDefaut[0].aUnTauxAvancementDepartemental,
          avecTauxAuJalonParDefaut[0].aUnTauxAvancementDepartemental,
        ]).toEqual([false, true]);
      }),
    );
  });
});
