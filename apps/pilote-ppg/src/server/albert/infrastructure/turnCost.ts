type Usage = { inputTokens?: number; outputTokens?: number };

type Step = {
  usage?: Usage;
  performance?: {
    stepTimeMs?: number;
    responseTimeMs?: number;
    timeToFirstOutputMs?: number;
  };
};

/** Ce que `onFinish` de `streamText` et le résultat de `generateText` exposent du tour. */
export type TurnEvent = {
  steps?: Step[];
  totalUsage?: Usage;
};

export type TurnCost = {
  total_input_tokens: number | null;
  total_output_tokens: number | null;
  step_count: number | null;
  duration_ms: number | null;
  time_to_first_output_ms: number | null;
  model_response_ms: number | null;
};

const sum = (values: (number | undefined)[]) =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);

/**
 * Le coût réel d'un tour, pour les colonnes de `llm_calls` (PIL-2084) : les
 * tokens cumulés sur toutes les étapes, leur nombre, la durée du tour, le
 * délai avant la première sortie du modèle et le temps passé à l'attendre.
 * Ce dernier, divisé par les tokens écrits, donne la vitesse de l'API : le
 * chiffre qui sépare un ralentissement du service d'une régression du code.
 *
 * Le SDK mesure déjà tout par étape (`steps[].performance`) : rien n'est
 * chronométré ici. Sans étapes dans l'évènement, les colonnes restent vides.
 */
export function turnCost({ event }: { event: TurnEvent }): TurnCost {
  const steps = event.steps ?? [];
  if (steps.length === 0) {
    return {
      total_input_tokens: null,
      total_output_tokens: null,
      step_count: null,
      duration_ms: null,
      time_to_first_output_ms: null,
      model_response_ms: null,
    };
  }

  const firstOutputMs = steps[0]?.performance?.timeToFirstOutputMs;
  return {
    total_input_tokens:
      event.totalUsage?.inputTokens ??
      sum(steps.map((step) => step.usage?.inputTokens)),
    total_output_tokens:
      event.totalUsage?.outputTokens ??
      sum(steps.map((step) => step.usage?.outputTokens)),
    step_count: steps.length,
    duration_ms: Math.round(
      sum(steps.map((step) => step.performance?.stepTimeMs)),
    ),
    // Mesuré en flux seulement
    time_to_first_output_ms:
      firstOutputMs === undefined ? null : Math.round(firstOutputMs),
    model_response_ms: Math.round(
      sum(steps.map((step) => step.performance?.responseTimeMs)),
    ),
  };
}
