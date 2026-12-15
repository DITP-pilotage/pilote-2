import { $Enums } from "@prisma/client";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { PrismaMesureSondeRepository } from "@/server/albert/infrastructure/PrismaMesureSondeRepository";
import { GetReferenceSondeQuery } from "@/server/albert/queries/GetReferenceSondeQuery";
import { GetSondeStatusQuery } from "@/server/albert/queries/GetSondeStatusQuery";
import { PrismaGestionContenuRepository } from "@/server/gestion-contenu/infrastructure/adapters/PrismaGestionContenuRepository";

const { NORMAL, PERTURBE } = $Enums.sonde_albert_status;

describe("GetSondeStatusQuery", () => {
  let query: GetSondeStatusQuery;

  beforeEach(() => {
    const prisma = new PrismaPilote();
    query = new GetSondeStatusQuery({
      mesureSondeRepository: new PrismaMesureSondeRepository({ prisma }),
      getReferenceSondeQuery: new GetReferenceSondeQuery({
        prisma,
        gestionContenuRepository: new PrismaGestionContenuRepository(),
      }),
    });
  });

  it(
    "donne le début de la perturbation, la dernière mesure et la référence",
    createIntegrationTest(async () => {
      // Given
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-14T13:00:00Z"),
        duration_ms: 4000,
        reference_ms: 4000,
        status: NORMAL,
      });
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-14T13:30:00Z"),
        duration_ms: 9000,
        reference_ms: 4000,
        status: NORMAL,
      });
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-14T14:00:00Z"),
        duration_ms: 9100,
        reference_ms: 4000,
        status: PERTURBE,
      });
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-14T14:30:00Z"),
        duration_ms: 9200,
        reference_ms: 4000,
        status: PERTURBE,
      });

      // When
      const result = await query.run();

      // Then
      expect(result).toEqual({
        status: PERTURBE,
        perturbationStartedAt: new Date("2026-12-14T13:30:00Z"),
        latest: {
          createdAt: new Date("2026-12-14T14:30:00Z"),
          durationMs: 9200,
          failureReason: null,
        },
        reference: { medianMs: null, days: 1, since: "2026-12-14" },
      });
    }),
  );

  it(
    "n'a pas de début de perturbation à l'état normal",
    createIntegrationTest(async () => {
      // Given
      await fixtures.mesureSondeAlbert({
        created_at: new Date("2026-12-14T13:00:00Z"),
        duration_ms: 4000,
        status: NORMAL,
      });

      // When
      const result = await query.run();

      // Then
      expect(result).toEqual({
        status: NORMAL,
        perturbationStartedAt: null,
        latest: {
          createdAt: new Date("2026-12-14T13:00:00Z"),
          durationMs: 4000,
          failureReason: null,
        },
        reference: { medianMs: null, days: 1, since: "2026-12-14" },
      });
    }),
  );

  it(
    "est à l'état normal sans mesure",
    createIntegrationTest(async () => {
      // When
      const result = await query.run();

      // Then
      expect(result).toEqual({
        status: NORMAL,
        perturbationStartedAt: null,
        latest: null,
        reference: { medianMs: null, days: 0, since: null },
      });
    }),
  );
});
