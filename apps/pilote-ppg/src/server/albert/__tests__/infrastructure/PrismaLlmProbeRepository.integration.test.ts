import { $Enums } from "@prisma/client";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import type { LlmProbe } from "@/server/albert/domain/LlmProbe";
import { PrismaLlmProbeRepository } from "@/server/albert/infrastructure/PrismaLlmProbeRepository";

const probe = (values: Partial<LlmProbe> & { createdAt: Date }): LlmProbe => ({
  model: "openweight-large",
  durationMs: 4000,
  timeToFirstOutputMs: 300,
  outputTokens: 622,
  failureReason: null,
  referenceMs: 4000,
  status: $Enums.llm_probe_status.NORMAL,
  ...values,
});

describe("PrismaLlmProbeRepository", () => {
  const repository = new PrismaLlmProbeRepository({
    prisma: new PrismaPilote(),
  });

  it(
    "rend la dernière mesure enregistrée, avec toutes ses colonnes",
    createIntegrationTest(async () => {
      // Given
      const latest = probe({
        createdAt: new Date("2026-12-14T13:30:00Z"),
        durationMs: null,
        timeToFirstOutputMs: null,
        outputTokens: null,
        failureReason: "HTTP_429",
        referenceMs: 4200,
        status: $Enums.llm_probe_status.DEGRADED,
      });
      await repository.save(latest);
      await repository.save(
        probe({ createdAt: new Date("2026-12-14T13:00:00Z") }),
      );

      // When
      const result = await repository.findLatest();

      // Then
      expect(result).toEqual(latest);
    }),
  );

  it(
    "rend la première mesure anormale d'une perturbation",
    createIntegrationTest(async () => {
      // Given
      const firstAbnormal = probe({
        createdAt: new Date("2026-12-14T13:30:00Z"),
        durationMs: 9000,
      });
      await repository.save(
        probe({ createdAt: new Date("2026-12-14T13:00:00Z") }),
      );
      await repository.save(firstAbnormal);
      await repository.save(
        probe({
          createdAt: new Date("2026-12-14T14:00:00Z"),
          durationMs: 9000,
          status: $Enums.llm_probe_status.DEGRADED,
        }),
      );
      await repository.save(
        probe({
          createdAt: new Date("2026-12-14T14:30:00Z"),
          durationMs: 9000,
          status: $Enums.llm_probe_status.DEGRADED,
        }),
      );

      // When
      const result = await repository.findLatestNormal();

      // Then
      expect(result).toEqual(firstAbnormal);
    }),
  );

  it(
    "ne rend rien sans mesure",
    createIntegrationTest(async () => {
      // When
      const result = {
        latest: await repository.findLatest(),
        latestNormal: await repository.findLatestNormal(),
      };

      // Then
      expect(result).toEqual({ latest: null, latestNormal: null });
    }),
  );
});
