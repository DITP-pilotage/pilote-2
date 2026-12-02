import { describe, expect, test } from "vitest";
import type { ModelMessage } from "ai";
import { renameLegacyPerimetres } from "@/server/albert/infrastructure/legacyPerimetres";

const toolCall = (input: unknown): ModelMessage => ({
  role: "assistant",
  content: [
    {
      type: "tool-call",
      toolCallId: "appel-1",
      toolName: "get_taux_avancement_territoire",
      input,
    },
  ],
});

describe("renameLegacyPerimetres", () => {
  test.each([
    { ancien: "TOUTES_REGIONS", actuel: "HABILITATION_REGION" },
    { ancien: "TOUS_DEPARTEMENTS", actuel: "HABILITATION_DEPARTEMENT" },
    { ancien: "TOUS_TERRITOIRES", actuel: "HABILITATION_TERRITOIRE" },
  ])("écrit $ancien sous son nom actuel", ({ ancien, actuel }) => {
    // When
    const messages = renameLegacyPerimetres({
      messages: [toolCall({ perimetre: { type: ancien }, jalon: 2026 })],
    });

    // Then
    expect(messages).toEqual([
      toolCall({ perimetre: { type: actuel }, jalon: 2026 }),
    ]);
  });

  test("laisse tels quels les autres appels et les autres messages", () => {
    // Given
    const messages: ModelMessage[] = [
      { role: "user", content: "Où en est TOUTES_REGIONS ?" },
      toolCall({
        perimetre: { type: "SELECTION", territoire_codes: ["REG-53"] },
      }),
      toolCall({ query: "TOUS_DEPARTEMENTS" }),
      { role: "assistant", content: "TOUS_TERRITOIRES" },
    ];

    // When
    const result = renameLegacyPerimetres({ messages });

    // Then
    expect(result).toEqual(messages);
  });
});
