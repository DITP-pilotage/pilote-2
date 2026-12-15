import { $Enums } from "@prisma/client";
import { DateTime } from "luxon";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import type { LlmProbe } from "@/server/albert/domain/LlmProbe";
import { PrismaLlmProbeRepository } from "@/server/albert/infrastructure/PrismaLlmProbeRepository";
import { GetProbeReferenceQuery } from "@/server/albert/queries/GetProbeReferenceQuery";

const MODEL = "openweight-large";

describe("GetProbeReferenceQuery", () => {
  const prisma = new PrismaPilote();
  const repository = new PrismaLlmProbeRepository({ prisma });
  const query = new GetProbeReferenceQuery({ prisma });

  const saveProbe = (createdAt: string, values: Partial<LlmProbe> = {}) =>
    repository.save({
      createdAt: new Date(createdAt),
      model: MODEL,
      durationMs: 4000,
      timeToFirstOutputMs: 300,
      outputTokens: 622,
      failureReason: null,
      referenceMs: null,
      status: $Enums.llm_probe_status.NORMAL,
      ...values,
    });

  it(
    "donne la médiane des mesures utilisables et ignore les autres",
    createIntegrationTest(async () => {
      // Given
      await saveProbe("2026-11-30T10:00:00Z", { durationMs: 3900 });
      await saveProbe("2026-12-01T10:00:00Z", { durationMs: 4000 });
      await saveProbe("2026-12-02T10:00:00Z", { durationMs: 4100 });
      await saveProbe("2026-12-03T10:00:00Z", { durationMs: 4200 });
      await saveProbe("2026-12-04T10:00:00Z", { durationMs: 4300 });
      // Un samedi
      await saveProbe("2026-12-05T10:00:00Z", { durationMs: 100 });
      // 7 h 59, puis 19 h, heure de Paris
      await saveProbe("2026-12-04T06:59:00Z", { durationMs: 100 });
      await saveProbe("2026-12-04T18:00:00Z", { durationMs: 100 });
      await saveProbe("2026-12-04T11:00:00Z", {
        durationMs: 100,
        model: "autre-modele",
      });
      await saveProbe("2026-12-04T12:00:00Z", {
        durationMs: 100,
        status: $Enums.llm_probe_status.DEGRADED,
      });
      await saveProbe("2026-12-04T13:00:00Z", {
        durationMs: null,
        failureReason: "TIMEOUT",
      });
      await saveProbe("2026-12-04T14:00:00Z", {
        durationMs: 9000,
        referenceMs: 4000,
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
    "n'a pas de référence sous 5 jours de mesures",
    createIntegrationTest(async () => {
      // Given
      await saveProbe("2026-11-30T10:00:00Z");
      await saveProbe("2026-12-01T10:00:00Z");
      await saveProbe("2026-12-02T10:00:00Z");
      await saveProbe("2026-12-03T10:00:00Z");

      // When
      const result = await query.run({ model: MODEL });

      // Then
      expect(result).toEqual({
        medianMs: null,
        days: 4,
        since: "2026-11-30",
      });
    }),
  );

  it(
    "garde les 30 derniers jours mesurés, même après une longue interruption",
    createIntegrationTest(async () => {
      // Given
      const weekdays = ({ from, count }: { from: string; count: number }) =>
        Array.from({ length: count * 2 }, (_, offset) =>
          DateTime.fromISO(from, { zone: "utc" }).plus({ days: offset }),
        )
          .filter((day) => day.weekday <= 5)
          .slice(0, count);
      // 11 jours ouvrés à partir du mardi 1er septembre, 20 à partir du lundi
      // 9 novembre : 31 jours, séparés par près de deux mois
      const days = [
        ...weekdays({ from: "2026-09-01T10:00:00Z", count: 11 }),
        ...weekdays({ from: "2026-11-09T10:00:00Z", count: 20 }),
      ];
      for (const day of days) {
        await saveProbe(day.toUTC().toISO()!);
      }

      // When
      const result = await query.run({ model: MODEL });

      // Then
      expect(result).toEqual({
        medianMs: 4000,
        days: 30,
        since: "2026-09-02",
      });
    }),
  );

  it(
    "suit l'heure d'été",
    createIntegrationTest(async () => {
      // Given
      // 8 h à Paris le lundi, 7 h 59 le mardi
      await saveProbe("2026-07-06T06:00:00Z");
      await saveProbe("2026-07-07T05:59:00Z");

      // When
      const result = await query.run({ model: MODEL });

      // Then
      expect(result).toEqual({
        medianMs: null,
        days: 1,
        since: "2026-07-06",
      });
    }),
  );

  it(
    "n'a ni jour ni début sans mesure",
    createIntegrationTest(async () => {
      // When
      const result = await query.run({ model: MODEL });

      // Then
      expect(result).toEqual({ medianMs: null, days: 0, since: null });
    }),
  );
});
