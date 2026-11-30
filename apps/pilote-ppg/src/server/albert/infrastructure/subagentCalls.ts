import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Un appel de sous-agent, tel qu'il est enregistré avec le tour dans
 * `llm_calls.subagent_calls` (PIL-2084) : l'outil qui l'a lancé, sa durée et
 * ses tokens. Ni la demande ni le texte rendu : rien de ce que dit
 * l'utilisateur ou de ce que lisent les outils n'y figure.
 */
export type SubagentCall = {
  tool: string;
  duration_ms: number;
  input_tokens: number;
  output_tokens: number;
};

/**
 * Les appels de sous-agents du tour en cours. Le contexte asynchrone évite de
 * faire passer un collecteur par chaque outil : il suit l'exécution des
 * outils et `onFinish`, en génération comme en flux
 * (`AlbertTurnCost.integration.test.ts` le vérifie : une montée de version du SDK
 * pourrait le défaire).
 */
const turnCalls = new AsyncLocalStorage<SubagentCall[]>();

/** Exécute `run` en collectant les appels de sous-agents qu'il déclenche. */
export function collectSubagentCalls<TResult>(
  run: (calls: SubagentCall[]) => TResult,
): TResult {
  const calls: SubagentCall[] = [];
  return turnCalls.run(calls, () => run(calls));
}

/** Sans tour en cours (un sous-agent appelé seul), l'appel n'est pas gardé. */
export function recordSubagentCall(call: SubagentCall) {
  turnCalls.getStore()?.push(call);
}
