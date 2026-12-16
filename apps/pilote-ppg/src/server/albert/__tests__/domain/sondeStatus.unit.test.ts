import { $Enums } from "@prisma/client";
import type {
  MesureBrute,
  MesureSonde,
} from "@/server/albert/domain/MesureSonde";
import {
  isAbnormal,
  isRecent,
  nextStatus,
} from "@/server/albert/domain/sondeStatus";

const { NORMAL, PERTURBE } = $Enums.sonde_albert_status;
const NOW = new Date("2026-12-14T14:00:00Z");
const HALF_HOUR_AGO = new Date("2026-12-14T13:30:00Z");
const TWO_HOURS_AGO = new Date("2026-12-14T12:00:00Z");
const REFERENCE_MS = 4000;
const NORMAL_MS = 4000;
const ABNORMAL_MS = 9000;

const mesureBrute = (durationMs: number): MesureBrute => ({
  model: "openweight-large",
  durationMs,
  timeToFirstOutputMs: 300,
  outputTokens: 622,
  failureReason: null,
});

const previousMesure = (
  values: Pick<MesureSonde, "status" | "durationMs"> & Partial<MesureSonde>,
): MesureSonde => ({
  ...mesureBrute(NORMAL_MS),
  createdAt: HALF_HOUR_AGO,
  referenceMs: REFERENCE_MS,
  ...values,
});

describe("isAbnormal", () => {
  it.each([
    {
      cas: "un échec, même sans référence",
      mesure: { durationMs: null, failureReason: "TIMEOUT", referenceMs: null },
      expected: true,
    },
    {
      cas: "plus de deux fois la référence",
      mesure: { durationMs: 8001, failureReason: null, referenceMs: 4000 },
      expected: true,
    },
    {
      cas: "exactement deux fois la référence",
      mesure: { durationMs: 8000, failureReason: null, referenceMs: 4000 },
      expected: false,
    },
    {
      cas: "une lenteur sans référence",
      mesure: { durationMs: 60000, failureReason: null, referenceMs: null },
      expected: false,
    },
  ])("$cas → $expected", ({ mesure, expected }) => {
    // When
    const result = isAbnormal(mesure);

    // Then
    expect(result).toEqual(expected);
  });
});

describe("isRecent", () => {
  it.each([
    { age: "1 h 59", createdAt: "2026-12-14T12:01:00Z", expected: true },
    { age: "2 h", createdAt: "2026-12-14T12:00:00Z", expected: false },
  ])("une mesure de $age → $expected", ({ createdAt, expected }) => {
    // When
    const result = isRecent({ createdAt: new Date(createdAt), now: NOW });

    // Then
    expect(result).toEqual(expected);
  });
});

describe("nextStatus", () => {
  it.each([
    {
      cas: "aucune mesure précédente, puis anormale",
      previous: null,
      durationMs: ABNORMAL_MS,
      expected: NORMAL,
    },
    {
      cas: "normal, anormale puis anormale",
      previous: previousMesure({ status: NORMAL, durationMs: ABNORMAL_MS }),
      durationMs: ABNORMAL_MS,
      expected: PERTURBE,
    },
    {
      cas: "normal, normale puis anormale",
      previous: previousMesure({ status: NORMAL, durationMs: NORMAL_MS }),
      durationMs: ABNORMAL_MS,
      expected: NORMAL,
    },
    {
      cas: "normal, anormale puis normale",
      previous: previousMesure({ status: NORMAL, durationMs: ABNORMAL_MS }),
      durationMs: NORMAL_MS,
      expected: NORMAL,
    },
    {
      cas: "perturbé, normale puis normale",
      previous: previousMesure({ status: PERTURBE, durationMs: NORMAL_MS }),
      durationMs: NORMAL_MS,
      expected: NORMAL,
    },
    {
      cas: "perturbé, anormale puis normale",
      previous: previousMesure({ status: PERTURBE, durationMs: ABNORMAL_MS }),
      durationMs: NORMAL_MS,
      expected: PERTURBE,
    },
    {
      cas: "perturbé, normale puis anormale",
      previous: previousMesure({ status: PERTURBE, durationMs: NORMAL_MS }),
      durationMs: ABNORMAL_MS,
      expected: PERTURBE,
    },
    {
      cas: "normal, anormale il y a 2 h puis anormale",
      previous: previousMesure({
        status: NORMAL,
        durationMs: ABNORMAL_MS,
        createdAt: TWO_HOURS_AGO,
      }),
      durationMs: ABNORMAL_MS,
      expected: NORMAL,
    },
    {
      cas: "perturbé, normale il y a 2 h puis normale",
      previous: previousMesure({
        status: PERTURBE,
        durationMs: NORMAL_MS,
        createdAt: TWO_HOURS_AGO,
      }),
      durationMs: NORMAL_MS,
      expected: PERTURBE,
    },
  ])("$cas → $expected", ({ previous, durationMs, expected }) => {
    // When
    const result = nextStatus({
      previous,
      mesureBrute: mesureBrute(durationMs),
      referenceMs: REFERENCE_MS,
      now: NOW,
    });

    // Then
    expect(result).toEqual(expected);
  });

  it("juge la mesure précédente avec sa propre référence", () => {
    // Given
    const slowWithoutReference = previousMesure({
      status: NORMAL,
      durationMs: ABNORMAL_MS,
      referenceMs: null,
    });

    // When
    const result = nextStatus({
      previous: slowWithoutReference,
      mesureBrute: mesureBrute(ABNORMAL_MS),
      referenceMs: REFERENCE_MS,
      now: NOW,
    });

    // Then
    expect(result).toEqual(NORMAL);
  });
});
