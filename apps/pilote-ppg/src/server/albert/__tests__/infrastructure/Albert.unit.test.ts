import { afterEach, describe, expect, test, vi } from "vitest";
import type { ModelMessage } from "ai";
import { z } from "zod";
import { Albert, SEARCH_SUBAGENT_REASONING } from "@/server/albert/Albert";
import { clarifyWithChoicesTool } from "@/server/albert/tools/clarifyWithChoices";

vi.mock("@/config", () => ({
  configuration: () => ({ albert: { apiKey: "cle-de-test", devTools: false } }),
}));

const saveLlmCall = vi.hoisted(() => vi.fn());

vi.mock("@/server/framework/persistence/PrismaTransaction", () => ({
  getPrisma: () => ({ llm_calls: { create: saveLlmCall } }),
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

function stubApi(content: string) {
  const fetchApi = vi.fn(async () => completion(content));
  vi.stubGlobal("fetch", fetchApi);
  return {
    sentBody: () =>
      z
        .record(z.string(), z.unknown())
        .parse(
          JSON.parse(String((fetchApi.mock.calls[0] as RequestInit[])[1].body)),
        ),
  };
}

const CLARIFICATION = {
  question: "Quel chantier souhaitez-vous cartographier ?",
  choices: [
    { label: "La carte du CH-001 par région", value: "CH-001" },
    { label: "La carte du CH-002 par région", value: "CH-002" },
  ],
};

const clarificationToolCall = () =>
  new Response(
    JSON.stringify({
      id: "chatcmpl-test",
      created: 0,
      model: "openweight-large",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: "appel-1",
                type: "function",
                function: {
                  name: "clarify_with_choices",
                  arguments: JSON.stringify(CLARIFICATION),
                },
              },
            ],
          },
          finish_reason: "tool_calls",
        },
      ],
      usage: { prompt_tokens: 120, completion_tokens: 40, total_tokens: 160 },
    }),
    { headers: { "Content-Type": "application/json" } },
  );

describe("réglages envoyés à l'API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    saveLlmCall.mockClear();
  });

  test("l'agent principal plafonne la longueur d'une étape, sans régler son raisonnement", async () => {
    // Given
    const api = stubApi("Bonjour");

    // When
    await Albert.generateText({
      chatId: "chat-1",
      prompt: "Bonjour",
      systemPrompt: "Tu es Albert.",
      userId: "utilisateur-1",
    });

    // Then
    expect(api.sentBody()).toEqual(
      expect.objectContaining({ max_tokens: 6000 }),
    );
    expect(api.sentBody()).not.toHaveProperty("reasoning_effort");
  });

  test("un sous-agent abaisse son raisonnement et plafonne sa sortie", async () => {
    // Given
    const api = stubApi(JSON.stringify({ codes: [] }));

    // When
    await Albert.generateStructuredOutput({
      toolName: "search_territoires",
      systemPrompt: "Tu identifies des territoires.",
      prompt: "Bretagne",
      schema: z.object({ codes: z.array(z.string()) }),
    });

    // Then
    expect(api.sentBody()).toEqual(
      expect.objectContaining({ reasoning_effort: "low", max_tokens: 2000 }),
    );
  });

  test("un sous-agent de recherche garde le niveau de raisonnement par défaut", async () => {
    // Given
    const api = stubApi(JSON.stringify({ codes: [] }));

    // When
    await Albert.generateStructuredOutput({
      toolName: "search_territoires",
      systemPrompt: "Tu identifies des territoires.",
      prompt: "Bretagne",
      schema: z.object({ codes: z.array(z.string()) }),
      reasoning: SEARCH_SUBAGENT_REASONING,
    });

    // Then
    expect(api.sentBody()).toEqual(
      expect.objectContaining({ reasoning_effort: "medium" }),
    );
  });
});

describe("tour clos par un encart de choix", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    saveLlmCall.mockClear();
  });

  test("n'appelle le modèle qu'une fois et enregistre les tokens de cet appel", async () => {
    // Given
    const fetchApi = vi.fn(async () => clarificationToolCall());
    vi.stubGlobal("fetch", fetchApi);

    // When
    const result = await Albert.generateText({
      chatId: "chat-1",
      prompt: "Je veux la cartographie du taux d'avancement par région",
      systemPrompt: "Tu es Albert.",
      userId: "utilisateur-1",
      tools: { clarify_with_choices: clarifyWithChoicesTool },
    });

    // Then
    expect({
      modelCalls: fetchApi.mock.calls.length,
      text: result.text,
      savedTokens: saveLlmCall.mock.calls.map(([{ data }]) => ({
        input_tokens: data.input_tokens,
        output_tokens: data.output_tokens,
      })),
    }).toEqual({
      modelCalls: 1,
      text: "Choisissez une option pour continuer.",
      savedTokens: [{ input_tokens: 120, output_tokens: 40 }],
    });
  });
});

describe("résultats volumineux des tours précédents", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    saveLlmCall.mockClear();
  });

  const LONG_COMMENT = "Deux postes restent vacants à Lille. ".repeat(20);

  const commentairesDuChantier = {
    chantier_nom: "Chantier",
    resultats: [
      {
        territoire_code: "DEPT-59",
        territoire_nom: "Nord",
        chantier_id: "CH-110",
        commentaires: [
          {
            type: "commentaires_sur_les_donnees",
            versions: Array.from({ length: 12 }, (_, index) => ({
              date_publication: `2026-${String(index + 1).padStart(2, "0")}-01`,
              contenu: LONG_COMMENT,
            })),
          },
        ],
      },
    ],
    types_non_accessibles: [],
  };

  const history: ModelMessage[] = [
    { role: "user", content: "Que disent les commentaires du CH-110 ?" },
    {
      role: "assistant",
      content: [
        {
          type: "tool-call",
          toolCallId: "appel-1",
          toolName: "get_chantier_commentaires",
          input: {},
        },
      ],
    },
    {
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId: "appel-1",
          toolName: "get_chantier_commentaires",
          output: { type: "json", value: commentairesDuChantier },
        },
      ],
    },
    { role: "assistant", content: "Voici les commentaires du CH-110." },
  ];

  test("generateText les envoie à l'API sans leurs textes longs", async () => {
    // Given
    const api = stubApi("Celui de décembre.");

    // When
    await Albert.generateText({
      chatId: "chat-1",
      prompt: "Lequel est le plus récent ?",
      history,
      systemPrompt: "Tu es Albert.",
      userId: "utilisateur-1",
    });

    // Then
    const sentMessages = JSON.stringify(api.sentBody().messages);
    expect(sentMessages).not.toContain("Deux postes restent vacants à Lille.");
    expect(sentMessages).toContain("Texte abrégé : pour le lire en entier");
  });
});
