import { describe, expect, test } from "vitest";
import { turnCost } from "@/server/albert/infrastructure/turnCost";

const step = ({
  inputTokens,
  outputTokens,
  stepTimeMs,
  responseTimeMs,
  timeToFirstOutputMs,
}: {
  inputTokens: number;
  outputTokens: number;
  stepTimeMs: number;
  responseTimeMs: number;
  timeToFirstOutputMs?: number;
}) => ({
  usage: { inputTokens, outputTokens },
  performance: { stepTimeMs, responseTimeMs, timeToFirstOutputMs },
});

describe("turnCost", () => {
  test("cumule les tokens et les durées des étapes, et garde le délai avant la première sortie de la première", () => {
    // Given
    const event = {
      steps: [
        step({
          inputTokens: 16000,
          outputTokens: 300,
          stepTimeMs: 4200.4,
          responseTimeMs: 2100.2,
          timeToFirstOutputMs: 850.6,
        }),
        step({
          inputTokens: 17000,
          outputTokens: 200,
          stepTimeMs: 1500.3,
          responseTimeMs: 1400.1,
          timeToFirstOutputMs: 700,
        }),
        step({
          inputTokens: 17500,
          outputTokens: 100,
          stepTimeMs: 900,
          responseTimeMs: 880,
          timeToFirstOutputMs: 600,
        }),
      ],
      totalUsage: { inputTokens: 50500, outputTokens: 600 },
    };

    // When
    const cost = turnCost({ event });

    // Then
    expect(cost).toEqual({
      total_input_tokens: 50500,
      total_output_tokens: 600,
      step_count: 3,
      duration_ms: 6601,
      time_to_first_output_ms: 851,
      model_response_ms: 4380,
    });
  });

  test("additionne les tokens des étapes quand l'évènement ne porte pas le cumul", () => {
    // Given
    const event = {
      steps: [
        step({
          inputTokens: 16000,
          outputTokens: 300,
          stepTimeMs: 4000,
          responseTimeMs: 2000,
        }),
        step({
          inputTokens: 17000,
          outputTokens: 200,
          stepTimeMs: 1000,
          responseTimeMs: 900,
        }),
      ],
    };

    // When
    const cost = turnCost({ event });

    // Then
    expect(cost).toEqual({
      total_input_tokens: 33000,
      total_output_tokens: 500,
      step_count: 2,
      duration_ms: 5000,
      time_to_first_output_ms: null,
      model_response_ms: 2900,
    });
  });

  test("laisse les colonnes vides sans étapes dans l'évènement", () => {
    // When
    const cost = turnCost({ event: {} });

    // Then
    expect(cost).toEqual({
      total_input_tokens: null,
      total_output_tokens: null,
      step_count: null,
      duration_ms: null,
      time_to_first_output_ms: null,
      model_response_ms: null,
    });
  });
});
