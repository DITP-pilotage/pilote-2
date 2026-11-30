import { afterEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { Albert } from "@/server/albert/Albert";

vi.mock("@/config", () => ({
  configuration: () => ({ albert: { apiKey: "cle-de-test", devTools: false } }),
}));

vi.mock("@/server/framework/persistence/PrismaTransaction", () => ({
  getPrisma: () => ({ llm_calls: { create: vi.fn() } }),
}));

const completion = (content: string) =>
  new Response(
    JSON.stringify({
      id: "chatcmpl-test",
      created: 0,
      model: "openweight-large",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content },
          finish_reason: "stop",
        },
      ],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    }),
    { headers: { "Content-Type": "application/json" } },
  );

function apiQuiRepond(content: string) {
  const fetchApi = vi.fn(async () => completion(content));
  vi.stubGlobal("fetch", fetchApi);
  return {
    corpsEnvoye: () =>
      z
        .record(z.string(), z.unknown())
        .parse(
          JSON.parse(String((fetchApi.mock.calls[0] as RequestInit[])[1].body)),
        ),
  };
}

describe("réglages envoyés à l'API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("l'agent principal plafonne la longueur d'une étape", async () => {
    // Given
    const api = apiQuiRepond("Bonjour");

    // When
    await Albert.generateText({
      chatId: "chat-1",
      prompt: "Bonjour",
      systemPrompt: "Tu es Albert.",
      userId: "utilisateur-1",
    });

    // Then
    expect(api.corpsEnvoye().max_tokens).toEqual(6000);
  });
});
