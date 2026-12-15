import { $Enums } from "@prisma/client";
import { mock, type MockProxy } from "vitest-mock-extended";
import type { LlmProbe, ProbeMeasure } from "@/server/albert/domain/LlmProbe";
import type { LlmProbeRepository } from "@/server/albert/domain/LlmProbeRepository";
import type { AlbertProbe } from "@/server/albert/infrastructure/AlbertProbe";
import type { GetProbeReferenceQuery } from "@/server/albert/queries/GetProbeReferenceQuery";
import { RunLlmProbeUseCase } from "@/server/albert/usecases/RunLlmProbeUseCase";

const { NORMAL, DEGRADED } = $Enums.llm_probe_status;

// 15 h à Paris
const NOW = new Date("2026-12-14T14:00:00Z");
const HALF_HOUR_AGO = new Date("2026-12-14T13:30:00Z");
const TWO_HOURS_AGO = new Date("2026-12-14T12:00:00Z");

const measure = (durationMs: number): ProbeMeasure => ({
  model: "openweight-large",
  durationMs,
  timeToFirstOutputMs: 300,
  outputTokens: 622,
  failureReason: null,
});

const probe = (
  values: Pick<LlmProbe, "createdAt" | "durationMs" | "status">,
): LlmProbe => ({
  ...measure(4000),
  referenceMs: 4000,
  ...values,
});

describe("RunLlmProbeUseCase", () => {
  let albertProbe: MockProxy<AlbertProbe>;
  let llmProbeRepository: MockProxy<LlmProbeRepository>;
  let getProbeReferenceQuery: MockProxy<GetProbeReferenceQuery>;
  let useCase: RunLlmProbeUseCase;

  beforeEach(() => {
    albertProbe = mock<AlbertProbe>();
    llmProbeRepository = mock<LlmProbeRepository>();
    getProbeReferenceQuery = mock<GetProbeReferenceQuery>();
    getProbeReferenceQuery.run.mockResolvedValue({
      medianMs: 4000,
      days: 30,
      since: "2026-11-02",
    });
    useCase = new RunLlmProbeUseCase({
      albertProbe,
      llmProbeRepository,
      getProbeReferenceQuery,
    });
  });

  it("enregistre la mesure sans message quand l'état ne change pas", async () => {
    // Given
    albertProbe.measure.mockResolvedValue(measure(4100));
    llmProbeRepository.findLatest.mockResolvedValue(
      probe({ createdAt: HALF_HOUR_AGO, durationMs: 4000, status: NORMAL }),
    );

    // When
    const result = await useCase.execute({ now: NOW });

    // Then
    const expected = probe({
      createdAt: NOW,
      durationMs: 4100,
      status: NORMAL,
    });
    expect(result).toEqual({ probe: expected, message: null });
    expect(llmProbeRepository.save.mock.calls).toEqual([[expected]]);
  });

  it("annonce le début d'une perturbation à la deuxième mesure anormale de suite", async () => {
    // Given
    const firstAbnormal = probe({
      createdAt: HALF_HOUR_AGO,
      durationMs: 9000,
      status: NORMAL,
    });
    albertProbe.measure.mockResolvedValue(measure(9500));
    llmProbeRepository.findLatest.mockResolvedValue(firstAbnormal);
    llmProbeRepository.findLatestNormal.mockResolvedValue(firstAbnormal);

    // When
    const result = await useCase.execute({ now: NOW });

    // Then
    const expected = probe({
      createdAt: NOW,
      durationMs: 9500,
      status: DEGRADED,
    });
    expect(result).toEqual({
      probe: expected,
      message:
        "⚠️ Albert est perturbé depuis 14 h 30\n\nLenteur : 9,5 s en réponse à la sonde, contre 4,0 s d'habitude (× 2,4)",
    });
    expect(llmProbeRepository.save.mock.calls).toEqual([[expected]]);
  });

  it("annonce le retour à la normale avec la durée de la perturbation", async () => {
    // Given
    albertProbe.measure.mockResolvedValue(measure(4100));
    llmProbeRepository.findLatest.mockResolvedValue(
      probe({ createdAt: HALF_HOUR_AGO, durationMs: 4000, status: DEGRADED }),
    );
    llmProbeRepository.findLatestNormal.mockResolvedValue(
      probe({ createdAt: TWO_HOURS_AGO, durationMs: 9000, status: NORMAL }),
    );

    // When
    const result = await useCase.execute({ now: NOW });

    // Then
    const expected = probe({
      createdAt: NOW,
      durationMs: 4100,
      status: NORMAL,
    });
    expect(result).toEqual({
      probe: expected,
      message:
        "✅ Albert est revenu à la normale à 15 h 00\n\nPerturbation de 2 h 00.",
    });
    expect(llmProbeRepository.save.mock.calls).toEqual([[expected]]);
  });

  it("cherche le début de la perturbation avant d'enregistrer la mesure de retour à la normale", async () => {
    // Given
    albertProbe.measure.mockResolvedValue(measure(4100));
    llmProbeRepository.findLatest.mockResolvedValue(
      probe({ createdAt: HALF_HOUR_AGO, durationMs: 4000, status: DEGRADED }),
    );
    llmProbeRepository.findLatestNormal.mockResolvedValue(
      probe({ createdAt: TWO_HOURS_AGO, durationMs: 9000, status: NORMAL }),
    );

    // When
    await useCase.execute({ now: NOW });

    // Then
    expect(llmProbeRepository.findLatestNormal).toHaveBeenCalledBefore(
      llmProbeRepository.save,
    );
  });
});
