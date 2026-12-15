import { $Enums } from "@prisma/client";
import { mock, type MockProxy } from "vitest-mock-extended";
import type {
  MesureBrute,
  MesureSonde,
} from "@/server/albert/domain/MesureSonde";
import type { MesureSondeRepository } from "@/server/albert/domain/MesureSondeRepository";
import type { SondeAlbert } from "@/server/albert/infrastructure/SondeAlbert";
import type { GetReferenceSondeQuery } from "@/server/albert/queries/GetReferenceSondeQuery";
import { RunSondeAlbertUseCase } from "@/server/albert/usecases/RunSondeAlbertUseCase";
import type { VariableContenuDisponibleEnv } from "@/server/gestion-contenu/domain/VariableContenuDisponible";
import type { RecupererToutesLesVariablesContenuUseCase } from "@/server/gestion-contenu/usecases/RecupererToutesLesVariablesContenuUseCase";

const { NORMAL, PERTURBE } = $Enums.sonde_albert_status;

// 15 h à Paris
const NOW = new Date("2026-12-14T14:00:00Z");
const HALF_HOUR_AGO = new Date("2026-12-14T13:30:00Z");
const TWO_HOURS_AGO = new Date("2026-12-14T12:00:00Z");

const mesureBrute = (durationMs: number): MesureBrute => ({
  model: "openweight-large",
  durationMs,
  timeToFirstOutputMs: 300,
  outputTokens: 622,
  failureReason: null,
});

const mesure = (
  values: Pick<MesureSonde, "createdAt" | "durationMs" | "status">,
): MesureSonde => ({
  ...mesureBrute(4000),
  referenceMs: 4000,
  ...values,
});

describe("RunSondeAlbertUseCase", () => {
  let sondeAlbert: MockProxy<SondeAlbert>;
  let mesureSondeRepository: MockProxy<MesureSondeRepository>;
  let getReferenceSondeQuery: MockProxy<GetReferenceSondeQuery>;
  let recupererToutesLesVariablesContenuUseCase: MockProxy<RecupererToutesLesVariablesContenuUseCase>;
  let useCase: RunSondeAlbertUseCase;

  beforeEach(() => {
    sondeAlbert = mock<SondeAlbert>();
    mesureSondeRepository = mock<MesureSondeRepository>();
    getReferenceSondeQuery = mock<GetReferenceSondeQuery>();
    getReferenceSondeQuery.run.mockResolvedValue({
      medianMs: 4000,
      days: 30,
      since: "2026-11-02",
    });
    recupererToutesLesVariablesContenuUseCase =
      mock<RecupererToutesLesVariablesContenuUseCase>();
    recupererToutesLesVariablesContenuUseCase.run.mockResolvedValue({
      NEXT_PUBLIC_FF_BANDEAU_ALBERT_PERTURBE: true,
    } as VariableContenuDisponibleEnv);
    useCase = new RunSondeAlbertUseCase({
      sondeAlbert,
      mesureSondeRepository,
      getReferenceSondeQuery,
      recupererToutesLesVariablesContenuUseCase,
    });
  });

  it("enregistre la mesure sans message quand l'état ne change pas", async () => {
    // Given
    sondeAlbert.measure.mockResolvedValue(mesureBrute(4100));
    mesureSondeRepository.findLatest.mockResolvedValue(
      mesure({ createdAt: HALF_HOUR_AGO, durationMs: 4000, status: NORMAL }),
    );

    // When
    const result = await useCase.execute({ now: NOW });

    // Then
    const expected = mesure({
      createdAt: NOW,
      durationMs: 4100,
      status: NORMAL,
    });
    expect(result).toEqual({ mesure: expected, message: null });
    expect(mesureSondeRepository.save.mock.calls).toEqual([[expected]]);
  });

  it("annonce le début d'une perturbation à la deuxième mesure anormale de suite", async () => {
    // Given
    const firstAbnormal = mesure({
      createdAt: HALF_HOUR_AGO,
      durationMs: 9000,
      status: NORMAL,
    });
    sondeAlbert.measure.mockResolvedValue(mesureBrute(9500));
    mesureSondeRepository.findLatest.mockResolvedValue(firstAbnormal);
    mesureSondeRepository.findLatestNormal.mockResolvedValue(firstAbnormal);

    // When
    const result = await useCase.execute({ now: NOW });

    // Then
    const expected = mesure({
      createdAt: NOW,
      durationMs: 9500,
      status: PERTURBE,
    });
    expect(result).toEqual({
      mesure: expected,
      message:
        "⚠️ Albert est perturbé depuis 14 h 30\n\nLenteur : 9,5 s en réponse à la sonde, contre 4,0 s d'habitude (× 2,4)\n\nLe bandeau est affiché aux utilisateurs.",
    });
    expect(mesureSondeRepository.save.mock.calls).toEqual([[expected]]);
  });

  it("annonce le retour à la normale avec la durée de la perturbation", async () => {
    // Given
    sondeAlbert.measure.mockResolvedValue(mesureBrute(4100));
    mesureSondeRepository.findLatest.mockResolvedValue(
      mesure({ createdAt: HALF_HOUR_AGO, durationMs: 4000, status: PERTURBE }),
    );
    mesureSondeRepository.findLatestNormal.mockResolvedValue(
      mesure({ createdAt: TWO_HOURS_AGO, durationMs: 9000, status: NORMAL }),
    );

    // When
    const result = await useCase.execute({ now: NOW });

    // Then
    const expected = mesure({
      createdAt: NOW,
      durationMs: 4100,
      status: NORMAL,
    });
    expect(result).toEqual({
      mesure: expected,
      message:
        "✅ Albert est revenu à la normale à 15 h 00\n\nPerturbation de 2 h 00. Le bandeau est retiré.",
    });
    expect(mesureSondeRepository.save.mock.calls).toEqual([[expected]]);
  });

  it("met fin à une perturbation due à une lenteur quand la référence est remise à zéro", async () => {
    // Given
    getReferenceSondeQuery.run.mockResolvedValue({
      medianMs: null,
      days: 0,
      since: null,
    });
    sondeAlbert.measure.mockResolvedValue(mesureBrute(9000));
    mesureSondeRepository.findLatest.mockResolvedValue({
      ...mesure({
        createdAt: HALF_HOUR_AGO,
        durationMs: 9000,
        status: PERTURBE,
      }),
      referenceMs: null,
    });
    mesureSondeRepository.findLatestNormal.mockResolvedValue(
      mesure({ createdAt: TWO_HOURS_AGO, durationMs: 9000, status: NORMAL }),
    );

    // When
    const result = await useCase.execute({ now: NOW });

    // Then
    expect(result).toEqual({
      mesure: {
        ...mesure({ createdAt: NOW, durationMs: 9000, status: NORMAL }),
        referenceMs: null,
      },
      message:
        "✅ Albert n'est plus signalé comme perturbé depuis 15 h 00\n\nRéférence en construction : seules les pannes sont détectées pour l'instant.",
    });
  });

  it("cherche le début de la perturbation avant d'enregistrer la mesure de retour à la normale", async () => {
    // Given
    sondeAlbert.measure.mockResolvedValue(mesureBrute(4100));
    mesureSondeRepository.findLatest.mockResolvedValue(
      mesure({ createdAt: HALF_HOUR_AGO, durationMs: 4000, status: PERTURBE }),
    );
    mesureSondeRepository.findLatestNormal.mockResolvedValue(
      mesure({ createdAt: TWO_HOURS_AGO, durationMs: 9000, status: NORMAL }),
    );

    // When
    await useCase.execute({ now: NOW });

    // Then
    expect(mesureSondeRepository.findLatestNormal).toHaveBeenCalledBefore(
      mesureSondeRepository.save,
    );
  });
});
