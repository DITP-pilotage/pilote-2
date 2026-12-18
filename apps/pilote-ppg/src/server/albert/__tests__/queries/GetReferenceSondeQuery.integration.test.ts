import { $Enums } from "@prisma/client";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { GetReferenceSondeQuery } from "@/server/albert/queries/GetReferenceSondeQuery";

const MODEL = "openweight-large";

describe("GetReferenceSondeQuery", () => {
  let query: GetReferenceSondeQuery;

  beforeEach(() => {
    query = new GetReferenceSondeQuery({ prisma: new PrismaPilote() });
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
});
