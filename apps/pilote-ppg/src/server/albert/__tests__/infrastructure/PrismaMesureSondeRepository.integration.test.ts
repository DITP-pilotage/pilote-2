import { $Enums } from "@prisma/client";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { PrismaMesureSondeRepository } from "@/server/albert/infrastructure/PrismaMesureSondeRepository";

const { NORMAL, PERTURBE } = $Enums.sonde_albert_status;

describe("PrismaMesureSondeRepository", () => {
  let repository: PrismaMesureSondeRepository;

  beforeEach(() => {
    repository = new PrismaMesureSondeRepository({
      prisma: new PrismaPilote(),
    });
  });

  describe("#save", () => {
    it(
      "enregistre toutes les valeurs de la mesure",
      createIntegrationTest(async (tx) => {
        // When
        await repository.save({
          createdAt: new Date("2026-12-14T13:30:00Z"),
          model: "openweight-large",
          durationMs: 9000,
          timeToFirstOutputMs: 350,
          outputTokens: 640,
          failureReason: "UNEXPECTED_OUTPUT",
          referenceMs: 4200,
          status: PERTURBE,
        });

        // Then
        const result = await tx.mesure_sonde_albert.findMany();
        expect(result).toEqual([
          {
            id: expect.any(String),
            created_at: new Date("2026-12-14T13:30:00Z"),
            model: "openweight-large",
            duration_ms: 9000,
            time_to_first_output_ms: 350,
            output_tokens: 640,
            failure_reason: "UNEXPECTED_OUTPUT",
            reference_ms: 4200,
            status: PERTURBE,
          },
        ]);
      }),
    );
  });

  describe("#findLatest", () => {
    it(
      "rend la mesure la plus récente, avec toutes ses valeurs",
      createIntegrationTest(async () => {
        // Given
        await fixtures.mesureSondeAlbert({
          created_at: new Date("2026-12-14T13:30:00Z"),
          duration_ms: 9000,
          time_to_first_output_ms: 350,
          output_tokens: 640,
          failure_reason: "UNEXPECTED_OUTPUT",
          reference_ms: 4200,
          status: PERTURBE,
        });
        await fixtures.mesureSondeAlbert({
          created_at: new Date("2026-12-14T13:00:00Z"),
        });

        // When
        const result = await repository.findLatest();

        // Then
        expect(result).toEqual({
          createdAt: new Date("2026-12-14T13:30:00Z"),
          model: "openweight-large",
          durationMs: 9000,
          timeToFirstOutputMs: 350,
          outputTokens: 640,
          failureReason: "UNEXPECTED_OUTPUT",
          referenceMs: 4200,
          status: PERTURBE,
        });
      }),
    );

    it(
      "ne rend rien sans mesure",
      createIntegrationTest(async () => {
        // When
        const result = await repository.findLatest();

        // Then
        expect(result).toBeNull();
      }),
    );
  });

  describe("#findLatestNormal", () => {
    it(
      "rend la première mesure anormale d'une perturbation, encore à l'état normal",
      createIntegrationTest(async () => {
        // Given
        await fixtures.mesureSondeAlbert({
          created_at: new Date("2026-12-14T13:00:00Z"),
          status: NORMAL,
        });
        await fixtures.mesureSondeAlbert({
          created_at: new Date("2026-12-14T13:30:00Z"),
          duration_ms: 9000,
          status: NORMAL,
        });
        await fixtures.mesureSondeAlbert({
          created_at: new Date("2026-12-14T14:00:00Z"),
          duration_ms: 9500,
          status: PERTURBE,
        });

        // When
        const result = await repository.findLatestNormal();

        // Then
        expect(result).toEqual({
          createdAt: new Date("2026-12-14T13:30:00Z"),
          model: "openweight-large",
          durationMs: 9000,
          timeToFirstOutputMs: 300,
          outputTokens: 622,
          failureReason: null,
          referenceMs: null,
          status: NORMAL,
        });
      }),
    );

    it(
      "ne rend rien sans mesure à l'état normal",
      createIntegrationTest(async () => {
        // Given
        await fixtures.mesureSondeAlbert({ status: PERTURBE });

        // When
        const result = await repository.findLatestNormal();

        // Then
        expect(result).toBeNull();
      }),
    );
  });
});
