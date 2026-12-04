import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { GetSituationChantierQuery } from "@/server/chantiers/infrastructure/queries/GetSituationChantierQuery";

describe("GetSituationChantierQuery", () => {
  let query: GetSituationChantierQuery;

  beforeEach(() => {
    query = new GetSituationChantierQuery({
      prisma: new PrismaPilote(),
    });
  });

  it(
    "retourne l'écart du jalon et la dernière évolution du jalon par défaut",
    createIntegrationTest(async () => {
      // Given
      const chantier = await fixtures.chantierIdentite();
      await fixtures.chantierTerritoire({
        id: chantier.id,
        territoire_code: "DEPT-75",
        code_insee: "75",
        maille: "DEPT",
        zone_id: "zone-1",
      });
      await fixtures.chantierTerritoireJalon({
        id: chantier.id,
        territoire_code: "DEPT-75",
        code_insee: "75",
        maille: "DEPT",
        zone_id: "zone-1",
        jalon: 2025,
        taux_avancement: 42.5,
        date_taux_avancement: new Date("2025-06-01"),
        ecart: 5.3,
        tendance: "HAUSSE",
        taux_avancement_precedent: 35.0,
        date_taux_avancement_precedent: new Date("2024-12-15"),
      });

      // When
      const result = await query.execute({
        chantierId: chantier.id,
        jalon: 2025,
        jalonParDefaut: 2025,
        territoireCode: "DEPT-75",
      });

      // Then
      expect(result).toEqual({
        ecart: 5.3,
        mediane: 42.5,
        derniereEvolution: {
          jalon: 2025,
          tendance: "HAUSSE",
          tauxAvancement: 42.5,
          dateTauxAvancement: "2025-06-01T00:00:00.000Z",
          tauxAvancementPrecedent: 35.0,
          dateTauxAvancementPrecedent: "2024-12-15T00:00:00.000Z",
        },
      });
    }),
  );

  it(
    "retourne null pour l'écart et la dernière évolution quand non renseignés",
    createIntegrationTest(async () => {
      // Given
      const chantier = await fixtures.chantierIdentite();
      await fixtures.chantierTerritoire({
        id: chantier.id,
        territoire_code: "NAT-FR",
        code_insee: "FR",
        maille: "NAT",
        zone_id: "zone-1",
      });
      await fixtures.chantierTerritoireJalon({
        id: chantier.id,
        territoire_code: "NAT-FR",
        code_insee: "FR",
        maille: "NAT",
        zone_id: "zone-1",
        jalon: 2025,
        taux_avancement: null,
        ecart: null,
      });

      // When
      const result = await query.execute({
        chantierId: chantier.id,
        jalon: 2025,
        jalonParDefaut: 2025,
        territoireCode: "NAT-FR",
      });

      // Then
      expect(result).toEqual({
        ecart: null,
        mediane: null,
        derniereEvolution: {
          jalon: 2025,
          tendance: null,
          tauxAvancement: null,
          dateTauxAvancement: null,
          tauxAvancementPrecedent: null,
          dateTauxAvancementPrecedent: null,
        },
      });
    }),
  );

  it(
    "lit la dernière évolution sur le jalon par défaut quand un autre jalon est sélectionné",
    createIntegrationTest(async () => {
      // Given
      const chantier = await fixtures.chantierIdentite();
      await fixtures.chantierTerritoire({
        id: chantier.id,
        territoire_code: "DEPT-75",
      });
      await fixtures.chantierTerritoireJalon({
        id: chantier.id,
        territoire_code: "DEPT-75",
        jalon: 2025,
        tendance: "BAISSE",
        ecart: -3,
      });
      await fixtures.chantierTerritoireJalon({
        id: chantier.id,
        territoire_code: "DEPT-75",
        jalon: 2026,
        tendance: "HAUSSE",
        taux_avancement: 51,
        date_taux_avancement: new Date("2026-07-01"),
        taux_avancement_precedent: 45,
        date_taux_avancement_precedent: new Date("2025-12-01"),
      });

      // When
      const result = await query.execute({
        chantierId: chantier.id,
        jalon: 2025,
        jalonParDefaut: 2026,
        territoireCode: "DEPT-75",
      });

      // Then
      expect(result).toEqual(
        expect.objectContaining({
          ecart: -3,
          derniereEvolution: {
            jalon: 2026,
            tendance: "HAUSSE",
            tauxAvancement: 51,
            dateTauxAvancement: "2026-07-01T00:00:00.000Z",
            tauxAvancementPrecedent: 45,
            dateTauxAvancementPrecedent: "2025-12-01T00:00:00.000Z",
          },
        }),
      );
    }),
  );

  it(
    "renvoie une dernière évolution vide sans ligne pour le jalon par défaut",
    createIntegrationTest(async () => {
      // Given
      const chantier = await fixtures.chantierIdentite();
      await fixtures.chantierTerritoire({
        id: chantier.id,
        territoire_code: "DEPT-75",
      });
      await fixtures.chantierTerritoireJalon({
        id: chantier.id,
        territoire_code: "DEPT-75",
        jalon: 2025,
        tendance: "BAISSE",
        taux_avancement: 30,
        taux_avancement_precedent: 40,
      });

      // When
      const result = await query.execute({
        chantierId: chantier.id,
        jalon: 2025,
        jalonParDefaut: 2026,
        territoireCode: "DEPT-75",
      });

      // Then
      expect(result.derniereEvolution).toEqual({
        jalon: 2026,
        tendance: null,
        tauxAvancement: null,
        dateTauxAvancement: null,
        tauxAvancementPrecedent: null,
        dateTauxAvancementPrecedent: null,
      });
    }),
  );

  it(
    "calcule la médiane correctement avec un nombre impair de territoires",
    createIntegrationTest(async () => {
      // Given
      const chantier = await fixtures.chantierIdentite();

      // 3 départements avec des taux d'avancement différents
      const depts = [
        { code: "DEPT-75", insee: "75", taux: 20.0 },
        { code: "DEPT-13", insee: "13", taux: 40.0 },
        { code: "DEPT-69", insee: "69", taux: 60.0 },
      ];

      for (const dept of depts) {
        await fixtures.chantierTerritoire({
          id: chantier.id,
          territoire_code: dept.code,
          code_insee: dept.insee,
          maille: "DEPT",
          zone_id: `zone-${dept.insee}`,
        });
        await fixtures.chantierTerritoireJalon({
          id: chantier.id,
          territoire_code: dept.code,
          code_insee: dept.insee,
          maille: "DEPT",
          zone_id: `zone-${dept.insee}`,
          jalon: 2025,
          taux_avancement: dept.taux,
        });
      }

      // When
      const result = await query.execute({
        chantierId: chantier.id,
        jalon: 2025,
        jalonParDefaut: 2025,
        territoireCode: "DEPT-75",
      });

      // Then — médiane de [20, 40, 60] = 40
      expect(result.mediane).toBe(40.0);
    }),
  );

  it(
    "calcule la médiane correctement avec un nombre pair de territoires",
    createIntegrationTest(async () => {
      // Given
      const chantier = await fixtures.chantierIdentite();

      const depts = [
        { code: "DEPT-75", insee: "75", taux: 20.0 },
        { code: "DEPT-13", insee: "13", taux: 40.0 },
        { code: "DEPT-69", insee: "69", taux: 60.0 },
        { code: "DEPT-31", insee: "31", taux: 80.0 },
      ];

      for (const dept of depts) {
        await fixtures.chantierTerritoire({
          id: chantier.id,
          territoire_code: dept.code,
          code_insee: dept.insee,
          maille: "DEPT",
          zone_id: `zone-${dept.insee}`,
        });
        await fixtures.chantierTerritoireJalon({
          id: chantier.id,
          territoire_code: dept.code,
          code_insee: dept.insee,
          maille: "DEPT",
          zone_id: `zone-${dept.insee}`,
          jalon: 2025,
          taux_avancement: dept.taux,
        });
      }

      // When
      const result = await query.execute({
        chantierId: chantier.id,
        jalon: 2025,
        jalonParDefaut: 2025,
        territoireCode: "DEPT-75",
      });

      // Then — médiane de [20, 40, 60, 80] = (40 + 60) / 2 = 50
      expect(result.mediane).toBe(50.0);
    }),
  );
});
