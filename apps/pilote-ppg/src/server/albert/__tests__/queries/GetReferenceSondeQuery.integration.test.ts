import { $Enums } from "@prisma/client";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { GetReferenceSondeQuery } from "@/server/albert/queries/GetReferenceSondeQuery";
import { PrismaGestionContenuRepository } from "@/server/gestion-contenu/infrastructure/adapters/PrismaGestionContenuRepository";

const MODEL = "openweight-large";

describe("GetReferenceSondeQuery", () => {
  let query: GetReferenceSondeQuery;

  beforeEach(() => {
    query = new GetReferenceSondeQuery({
      prisma: new PrismaPilote(),
      gestionContenuRepository: new PrismaGestionContenuRepository(),
    });
  });

  it(
    "calcule la référence sur les mesures du modèle enregistrées à l'état normal",
    createIntegrationTest(async () => {
      // Given
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-11-30T10:00:00Z"),
        duration_ms: 3900,
      });
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-01T10:00:00Z"),
        duration_ms: 4000,
      });
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-02T10:00:00Z"),
        duration_ms: 4100,
      });
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-03T10:00:00Z"),
        duration_ms: 4200,
      });
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-04T10:00:00Z"),
        duration_ms: 4300,
      });
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-04T11:00:00Z"),
        duration_ms: 100,
        model: "autre-modele",
      });
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-04T12:00:00Z"),
        duration_ms: 100,
        status: $Enums.sonde_albert_status.PERTURBE,
      });
      // Première mesure anormale d'une perturbation, encore à l'état normal
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-04T13:00:00Z"),
        duration_ms: 9000,
        reference_ms: 4000,
      });

      // When
      const result = await query.run({ model: MODEL });

      // Then
      expect(result).toEqual({
        medianMs: 4100,
        days: 5,
        since: "2026-11-30",
      });
    }),
  );

  it(
    "ne compte que les mesures postérieures à la remise à zéro",
    createIntegrationTest(async () => {
      // Given
      for (const day of ["11-30", "12-01", "12-02", "12-03", "12-04"]) {
        await fixtures.mesureSondeAlbert({
          created_at: new Date(`2026-${day}T10:00:00Z`),
          duration_ms: 4000,
        });
      }
      for (const day of ["12-07", "12-08", "12-09", "12-10", "12-11"]) {
        await fixtures.mesureSondeAlbert({
          created_at: new Date(`2026-${day}T10:00:00Z`),
          duration_ms: 6000,
        });
      }
      // Une heure avant la remise à zéro
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-07T08:00:00Z"),
        duration_ms: 100,
      });
      await fixtures.gestionContenu({
        nom_variable_contenu: "NEXT_BD_SONDE_ALBERT_DEBUT_REFERENCE",
        valeur_variable_contenu: "2026-12-07T09:00:00.000Z",
      });

      // When
      const result = await query.run({ model: MODEL });

      // Then
      expect(result).toEqual({
        medianMs: 6000,
        days: 5,
        since: "2026-12-07",
      });
    }),
  );
});
