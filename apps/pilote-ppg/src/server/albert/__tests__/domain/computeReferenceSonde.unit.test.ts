import { DateTime } from "luxon";
import {
  computeReferenceSonde,
  type MesureForReference,
} from "@/server/albert/domain/computeReferenceSonde";

const mesure = (
  createdAt: string,
  values: Partial<MesureForReference> = {},
): MesureForReference => ({
  createdAt: new Date(createdAt),
  durationMs: 4000,
  failureReason: null,
  referenceMs: null,
  ...values,
});

/** Une mesure par jour, du lundi 30 novembre au vendredi 4 décembre. */
const WEEK = [
  mesure("2026-11-30T10:00:00Z", { durationMs: 3900 }),
  mesure("2026-12-01T10:00:00Z", { durationMs: 4000 }),
  mesure("2026-12-02T10:00:00Z", { durationMs: 4100 }),
  mesure("2026-12-03T10:00:00Z", { durationMs: 4200 }),
  mesure("2026-12-04T10:00:00Z", { durationMs: 4300 }),
];

const weekdays = ({ from, count }: { from: string; count: number }) =>
  Array.from({ length: count * 2 }, (_, offset) =>
    DateTime.fromISO(from, { zone: "utc" }).plus({ days: offset }),
  )
    .filter((day) => day.weekday <= 5)
    .slice(0, count)
    .map((day) => mesure(day.toISO()!));

describe("computeReferenceSonde", () => {
  it("donne la médiane des mesures de la semaine", () => {
    // When
    const result = computeReferenceSonde({ mesures: WEEK });

    // Then
    expect(result).toEqual({ medianMs: 4100, days: 5, since: "2026-11-30" });
  });

  it.each([
    {
      cas: "prise un samedi",
      ignored: mesure("2026-12-05T10:00:00Z", { durationMs: 100 }),
    },
    {
      cas: "prise à 7 h 59, heure de Paris",
      ignored: mesure("2026-12-04T06:59:00Z", { durationMs: 100 }),
    },
    {
      cas: "prise à 19 h, heure de Paris",
      ignored: mesure("2026-12-04T18:00:00Z", { durationMs: 100 }),
    },
    {
      cas: "en échec",
      ignored: mesure("2026-12-04T13:00:00Z", {
        durationMs: null,
        failureReason: "TIMEOUT",
      }),
    },
    {
      cas: "anormalement lente",
      ignored: mesure("2026-12-04T14:00:00Z", {
        durationMs: 9000,
        referenceMs: 4000,
      }),
    },
  ])("ignore une mesure $cas", ({ ignored }) => {
    // When
    const result = computeReferenceSonde({ mesures: [...WEEK, ignored] });

    // Then
    expect(result).toEqual({ medianMs: 4100, days: 5, since: "2026-11-30" });
  });

  it("n'a pas de référence sous 5 jours de mesures", () => {
    // When
    const result = computeReferenceSonde({ mesures: WEEK.slice(0, 4) });

    // Then
    expect(result).toEqual({ medianMs: null, days: 4, since: "2026-11-30" });
  });

  it("garde les 30 derniers jours mesurés, même après une longue interruption", () => {
    // Given
    // 11 jours ouvrés à partir du mardi 1er septembre, 20 à partir du lundi
    // 9 novembre : 31 jours, séparés par près de deux mois
    const mesures = [
      ...weekdays({ from: "2026-09-01T10:00:00Z", count: 11 }),
      ...weekdays({ from: "2026-11-09T10:00:00Z", count: 20 }),
    ];

    // When
    const result = computeReferenceSonde({ mesures });

    // Then
    expect(result).toEqual({ medianMs: 4000, days: 30, since: "2026-09-02" });
  });

  it("suit l'heure d'été", () => {
    // Given
    // 8 h à Paris le lundi, 7 h 59 le mardi
    const mesures = [
      mesure("2026-07-06T06:00:00Z"),
      mesure("2026-07-07T05:59:00Z"),
    ];

    // When
    const result = computeReferenceSonde({ mesures });

    // Then
    expect(result).toEqual({ medianMs: null, days: 1, since: "2026-07-06" });
  });

  it("n'a ni jour ni début sans mesure", () => {
    // When
    const result = computeReferenceSonde({ mesures: [] });

    // Then
    expect(result).toEqual({ medianMs: null, days: 0, since: null });
  });
});
