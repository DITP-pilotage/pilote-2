import { randomUUID } from "node:crypto";
import { evalite } from "evalite";
import { AssistantIA } from "@/server/albert/AssistantIA";
import { construireAgentContextTerritoire } from "@/components/PageAccueil/agentContextTerritoire";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import {
  EVAL_TIMEOUT_MS,
  seedEvalWorld,
  seedWorldPerFile,
  type EvalProfile,
} from "../world";

/**
 * Niveau 1 — taille du contexte (PIL-2084).
 *
 * Le prompt système et les définitions d'outils sont relus à chaque étape de
 * chaque tour : tout ce qu'on y ajoute se paie en latence, à 80 ms environ
 * par millier de tokens. L'eval échoue quand la première étape d'un tour
 * sans historique dépasse le seuil, pour qu'un ajout au prompt ou une
 * description d'outil qui enfle se voie avant la production.
 *
 * Mesuré le 2026-11-29 : 16 300 tokens (DITP) et 15 700 (coordinateur), pour
 * un seuil à 20 000.
 */

const MAX_FIRST_STEP_TOKENS = 20_000;

type ContextCase = { profile: EvalProfile; question: string };
type ContextSize = { firstStepInputTokens: number };

const CASES: ContextCase[] = [
  { profile: "ditp", question: "Bonjour" },
  { profile: "coordinateur", question: "Bonjour" },
];

const world = seedWorldPerFile(seedEvalWorld);

evalite<ContextCase, ContextSize, undefined>("1 · Taille du contexte", {
  data: () => CASES.map((testCase) => ({ input: testCase })),

  task: async (input) => {
    let size: ContextSize | undefined;

    await createIntegrationTest(
      async () => {
        const { habilitations, userId } = world().users[input.profile];
        const result = await AssistantIA.generateText({
          chatId: randomUUID(),
          question: input.question,
          habilitations,
          agentContext: construireAgentContextTerritoire({
            territoireCode: "REG-53",
            jalon: 2025,
          }),
          userId,
        });
        size = {
          firstStepInputTokens: result.steps[0]?.usage.inputTokens ?? 0,
        };
      },
      { timeout: EVAL_TIMEOUT_MS },
    )();

    return size!;
  },

  scorers: [
    {
      name: "Contexte de la première étape",
      description: `La première étape d'un tour sans historique lit au plus ${MAX_FIRST_STEP_TOKENS} tokens.`,
      scorer: ({ output }) => ({
        score:
          output.firstStepInputTokens > 0 &&
          output.firstStepInputTokens <= MAX_FIRST_STEP_TOKENS
            ? 1
            : 0,
        metadata: `${output.firstStepInputTokens} tokens`,
      }),
    },
  ],

  columns: ({ input, output }) => [
    { label: "Profil", value: input.profile },
    { label: "Message", value: input.question },
    { label: "Contexte", value: `${output.firstStepInputTokens} tokens` },
  ],
});
