import { $Enums } from "@prisma/client";
import { mock } from "vitest-mock-extended";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import type { LlmProbe, ProbeMeasure } from "@/server/albert/domain/LlmProbe";
import type { TeamNotifier } from "@/server/albert/domain/TeamNotifier";
import type { AlbertProbe } from "@/server/albert/infrastructure/AlbertProbe";
import { PrismaLlmProbeRepository } from "@/server/albert/infrastructure/PrismaLlmProbeRepository";
import { GetProbeReferenceQuery } from "@/server/albert/queries/GetProbeReferenceQuery";
import { RunLlmProbeUseCase } from "@/server/albert/usecases/RunLlmProbeUseCase";

const { NORMAL, DEGRADED } = $Enums.llm_probe_status;
const HALF_HOUR_MS = 30 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const success = (durationMs: number): ProbeMeasure => ({
  model: "openweight-large",
  durationMs,
  timeToFirstOutputMs: 300,
  outputTokens: 622,
  failureReason: null,
});

const TIMEOUT: ProbeMeasure = {
  model: "openweight-large",
  durationMs: null,
  timeToFirstOutputMs: null,
  outputTokens: null,
  failureReason: "TIMEOUT",
};

describe("RunLlmProbeUseCase", () => {
  const prisma = new PrismaPilote();
  const llmProbeRepository = new PrismaLlmProbeRepository({ prisma });

  const saveProbe = ({
    createdAt,
    ...values
  }: { createdAt: Date } & Partial<LlmProbe>) =>
    llmProbeRepository.save({
      ...success(4000),
      createdAt,
      referenceMs: null,
      status: NORMAL,
      ...values,
    });

  /** 4 s par jour, du lundi 30 novembre au vendredi 4 décembre. */
  const saveReference = async () => {
    for (const day of ["11-30", "12-01", "12-02", "12-03", "12-04"]) {
      await saveProbe({ createdAt: new Date(`2026-${day}T10:00:00Z`) });
    }
  };

  const setUp = () => {
    const albertProbe = mock<AlbertProbe>();
    const teamNotifier = mock<TeamNotifier>();
    const useCase = new RunLlmProbeUseCase({
      albertProbe,
      llmProbeRepository,
      getProbeReferenceQuery: new GetProbeReferenceQuery({ prisma }),
      teamNotifier,
    });

    /** Une mesure toutes les 30 minutes à partir de `from`. */
    const runEveryHalfHour = async ({
      from,
      measures,
    }: {
      from: string;
      measures: ProbeMeasure[];
    }) => {
      const probes: LlmProbe[] = [];
      for (const [index, measure] of measures.entries()) {
        albertProbe.measure.mockResolvedValueOnce(measure);
        probes.push(
          await useCase.execute({
            now: new Date(new Date(from).getTime() + index * HALF_HOUR_MS),
          }),
        );
      }
      return probes;
    };

    return { runEveryHalfHour, teamNotifier };
  };

  it(
    "prévient une fois au début et une fois à la fin d'une perturbation",
    createIntegrationTest(async (tx) => {
      // Given
      await saveReference();
      const { runEveryHalfHour, teamNotifier } = setUp();

      // When
      const probes = await runEveryHalfHour({
        from: "2026-12-14T13:00:00Z",
        measures: [4100, 9000, 9500, 9000, 4000, 4100].map(success),
      });

      // Then
      expect(probes.map(({ status }) => status)).toEqual([
        NORMAL,
        NORMAL,
        DEGRADED,
        DEGRADED,
        DEGRADED,
        NORMAL,
      ]);
      expect(teamNotifier.notify.mock.calls).toEqual([
        [
          {
            message:
              "⚠️ Albert est perturbé depuis 14 h 30\n\nLenteur : 9,5 s en réponse à la sonde, contre 4,0 s d'habitude (× 2,4)",
          },
        ],
        [
          {
            message:
              "✅ Albert est revenu à la normale à 16 h 30\n\nPerturbation de 2 h 00.",
          },
        ],
      ]);
      const saved = await tx.llm_probes.findMany({
        where: { created_at: { gte: new Date("2026-12-14T00:00:00Z") } },
        orderBy: { created_at: "asc" },
        select: { created_at: true, duration_ms: true, reference_ms: true },
      });
      expect(saved).toEqual([
        {
          created_at: new Date("2026-12-14T13:00:00Z"),
          duration_ms: 4100,
          reference_ms: 4000,
        },
        {
          created_at: new Date("2026-12-14T13:30:00Z"),
          duration_ms: 9000,
          reference_ms: 4000,
        },
        {
          created_at: new Date("2026-12-14T14:00:00Z"),
          duration_ms: 9500,
          reference_ms: 4000,
        },
        {
          created_at: new Date("2026-12-14T14:30:00Z"),
          duration_ms: 9000,
          reference_ms: 4000,
        },
        {
          created_at: new Date("2026-12-14T15:00:00Z"),
          duration_ms: 4000,
          reference_ms: 4000,
        },
        {
          created_at: new Date("2026-12-14T15:30:00Z"),
          duration_ms: 4100,
          reference_ms: 4000,
        },
      ]);
    }),
  );

  it(
    "détecte encore une lenteur après plus de 30 jours, et une rechute juste après",
    createIntegrationTest(async () => {
      // Given
      await saveReference();
      const firstSlowDay = new Date("2026-12-07T10:00:00Z").getTime();
      const lastSlowDay = new Date("2027-01-20T10:00:00Z").getTime();
      for (let day = firstSlowDay; day <= lastSlowDay; day += DAY_MS) {
        await saveProbe({
          createdAt: new Date(day),
          durationMs: 9000,
          referenceMs: 4000,
          status: DEGRADED,
        });
      }
      const { runEveryHalfHour } = setUp();

      // When
      const probes = await runEveryHalfHour({
        from: "2027-01-21T09:00:00Z",
        measures: [9000, 4000, 4000, 9000, 9000].map(success),
      });

      // Then
      expect(
        probes.map(({ status, referenceMs }) => ({ status, referenceMs })),
      ).toEqual([
        { status: DEGRADED, referenceMs: 4000 },
        { status: DEGRADED, referenceMs: 4000 },
        { status: NORMAL, referenceMs: 4000 },
        { status: NORMAL, referenceMs: 4000 },
        { status: DEGRADED, referenceMs: 4000 },
      ]);
    }),
  );

  it(
    "sans référence, détecte une panne mais pas une lenteur",
    createIntegrationTest(async () => {
      // Given
      const { runEveryHalfHour, teamNotifier } = setUp();

      // When
      const probes = await runEveryHalfHour({
        from: "2026-12-14T13:00:00Z",
        measures: [success(60000), success(60000), TIMEOUT, TIMEOUT],
      });

      // Then
      expect(probes.map(({ status }) => status)).toEqual([
        NORMAL,
        NORMAL,
        NORMAL,
        DEGRADED,
      ]);
      expect(teamNotifier.notify.mock.calls).toEqual([
        [
          {
            message:
              "⚠️ Albert est perturbé depuis 15 h 00\n\nPanne : aucune réponse en 25 secondes",
          },
        ],
      ]);
    }),
  );
});
