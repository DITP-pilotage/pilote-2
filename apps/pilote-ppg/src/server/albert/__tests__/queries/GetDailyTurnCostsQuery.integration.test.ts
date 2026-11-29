import { randomUUID } from "node:crypto";
import { DateTime } from "luxon";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { GetDailyTurnCostsQuery } from "@/server/albert/queries/GetDailyTurnCostsQuery";

const PARIS = "Europe/Paris";

/** Midi, heure de Paris, il y a `daysAgo` jours : loin de tout changement de jour. */
const noon = (daysAgo: number) =>
  DateTime.now().setZone(PARIS).minus({ days: daysAgo }).set({ hour: 12 });

const day = (daysAgo: number) => noon(daysAgo).toFormat("yyyy-MM-dd");

describe("GetDailyTurnCostsQuery", () => {
  const prismaPilote = new PrismaPilote();
  const buildQuery = () => new GetDailyTurnCostsQuery({ prisma: prismaPilote });

  it(
    "donne les médianes des tours de chaque jour, du plus récent au plus ancien, sans les tours dont le coût n'est pas enregistré",
    createIntegrationTest(async (tx) => {
      // Given
      const utilisateur = await fixtures.utilisateur({});
      const turn = (
        daysAgo: number,
        cost: {
          step_count: number;
          duration_ms: number;
          time_to_first_output_ms: number;
          model_response_ms: number;
          total_input_tokens: number;
          total_output_tokens: number;
        } | null,
      ) =>
        tx.llm_calls.create({
          data: {
            chat_id: randomUUID(),
            utilisateur_id: utilisateur.id,
            transcript: {},
            model: "openweight-large",
            created_at: noon(daysAgo).toJSDate(),
            ...cost,
          },
        });
      await turn(1, {
        step_count: 2,
        duration_ms: 4000,
        time_to_first_output_ms: 800,
        model_response_ms: 3000,
        total_input_tokens: 32000,
        total_output_tokens: 500,
      });
      await turn(1, {
        step_count: 3,
        duration_ms: 6000,
        time_to_first_output_ms: 1000,
        model_response_ms: 5000,
        total_input_tokens: 48000,
        total_output_tokens: 500,
      });
      await turn(1, {
        step_count: 5,
        duration_ms: 20000,
        time_to_first_output_ms: 3000,
        model_response_ms: 14000,
        total_input_tokens: 90000,
        total_output_tokens: 1000,
      });
      await turn(2, {
        step_count: 1,
        duration_ms: 2000,
        time_to_first_output_ms: 500,
        model_response_ms: 1800,
        total_input_tokens: 16000,
        total_output_tokens: 100,
      });
      // Un tour d'avant l'enregistrement du coût, et un tour hors de la période
      await turn(1, null);
      await turn(45, {
        step_count: 1,
        duration_ms: 2000,
        time_to_first_output_ms: 500,
        model_response_ms: 1800,
        total_input_tokens: 16000,
        total_output_tokens: 100,
      });

      // When
      const costs = await buildQuery().run({ days: 30 });

      // Then
      expect(costs).toEqual([
        {
          day: day(1),
          turns: 3,
          medianDurationMs: 6000,
          medianTimeToFirstOutputMs: 1000,
          medianMsPerOutputToken: 10,
          medianStepCount: 3,
          medianInputTokens: 48000,
        },
        {
          day: day(2),
          turns: 1,
          medianDurationMs: 2000,
          medianTimeToFirstOutputMs: 500,
          medianMsPerOutputToken: 18,
          medianStepCount: 1,
          medianInputTokens: 16000,
        },
      ]);
    }),
  );
});
