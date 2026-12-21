import { z } from "zod";
import {
  SondeAlbert,
  SONDE_QUESTION,
} from "@/server/albert/infrastructure/SondeAlbert";
import { logger } from "@/server/framework/logger";

vi.mock("@/config", () => ({
  configuration: () => ({ albert: { apiKey: "cle-de-test", devTools: false } }),
}));

vi.mock("@/server/framework/logger", () => ({ logger: { warn: vi.fn() } }));

const numbers = ({ count, separator }: { count: number; separator: string }) =>
  Array.from({ length: count }, (_, index) => index + 1).join(separator);

const fragment = (content: string, finishReason: string | null = null) =>
  `data: ${JSON.stringify({
    id: "chatcmpl-test",
    object: "chat.completion.chunk",
    created: 0,
    model: "openweight-large",
    choices: [{ index: 0, delta: { content }, finish_reason: finishReason }],
  })}\n\n`;

const USAGE = `data: ${JSON.stringify({
  id: "chatcmpl-test",
  object: "chat.completion.chunk",
  created: 0,
  model: "openweight-large",
  choices: [],
  usage: { prompt_tokens: 30, completion_tokens: 622, total_tokens: 652 },
})}\n\n`;

const answer = (content: string) => [
  fragment(content),
  fragment("", "stop"),
  USAGE,
  "data: [DONE]\n\n",
];

/** Une réponse en flux, qui se termine, se coupe ou reste ouverte. */
const stream = (
  parts: string[],
  ending: "closed" | "broken" | "open" = "closed",
) =>
  new Response(
    new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();
        parts.forEach((part) => controller.enqueue(encoder.encode(part)));
        if (ending === "closed") controller.close();
      },
      pull(controller) {
        if (ending === "broken") controller.error(new Error("coupure"));
      },
    }),
    { headers: { "Content-Type": "text/event-stream" } },
  );

const stubApi = (respond: (init: RequestInit) => Promise<Response>) => {
  const fetchApi = vi.fn((_url: string, init: RequestInit) => respond(init));
  vi.stubGlobal("fetch", fetchApi);
  return fetchApi;
};

const neverResponds = (init: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });

describe("SondeAlbert", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it.each([", ", ","])(
    "mesure une réponse exacte, séparée par « %s »",
    async (separator) => {
      // Given
      stubApi(async () => stream(answer(numbers({ count: 300, separator }))));

      // When
      const result = await new SondeAlbert().measure();

      // Then
      expect(result).toEqual({
        model: "openweight-large",
        durationMs: expect.any(Number),
        timeToFirstOutputMs: expect.any(Number),
        outputTokens: 622,
        failureReason: null,
      });
    },
  );

  it("pose la question seule, sans prompt système ni hasard", async () => {
    // Given
    const fetchApi = stubApi(async () =>
      stream(answer(numbers({ count: 300, separator: "," }))),
    );

    // When
    await new SondeAlbert().measure();

    // Then
    const body = z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(String(fetchApi.mock.calls[0][1].body)));
    expect(body).toEqual(
      expect.objectContaining({
        model: "openweight-large",
        messages: [{ role: "user", content: SONDE_QUESTION }],
        temperature: 0,
        reasoning_effort: "low",
        stream: true,
      }),
    );
  });

  it.each([
    {
      cas: "un statut 429",
      respond: async () =>
        Response.json({ error: { message: "quota" } }, { status: 429 }),
      failureReason: "HTTP_429",
    },
    {
      cas: "une erreur 500 au milieu du flux",
      respond: async () =>
        stream([
          fragment("1,2"),
          `data: ${JSON.stringify({ error: { message: "panne", type: "server_error", code: 500 } })}\n\n`,
          "data: [DONE]\n\n",
        ]),
      failureReason: "HTTP_500",
    },
    {
      cas: "une connexion coupée pendant la réponse",
      respond: async () => stream([fragment("1,2")], "broken"),
      failureReason: "UNKNOWN",
    },
    {
      cas: "une API injoignable",
      respond: async () => {
        throw new TypeError("fetch failed");
      },
      failureReason: "UNKNOWN",
    },
    {
      cas: "aucune réponse dans le délai",
      respond: neverResponds,
      failureReason: "TIMEOUT",
    },
    {
      cas: "une réponse qui ne se termine pas dans le délai",
      respond: async () => stream([fragment("1,2")], "open"),
      failureReason: "TIMEOUT",
    },
    {
      cas: "une suite arrêtée à 150",
      respond: async () =>
        stream(answer(numbers({ count: 150, separator: "," }))),
      failureReason: "UNEXPECTED_OUTPUT",
    },
    {
      cas: "une réponse vide",
      respond: async () => stream(answer("")),
      failureReason: "UNEXPECTED_OUTPUT",
    },
    {
      cas: "un refus",
      respond: async () => stream(answer("Je ne peux pas y répondre.")),
      failureReason: "UNEXPECTED_OUTPUT",
    },
  ])(
    "compte $cas comme un échec, sans nouvel essai",
    async ({ respond, failureReason }) => {
      // Given
      const fetchApi = stubApi(respond);

      // When
      const result = await new SondeAlbert().measure({ timeoutMs: 200 });

      // Then
      expect(result).toEqual(
        expect.objectContaining({ durationMs: null, failureReason }),
      );
      expect(fetchApi).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    {
      cas: "le message de l'API",
      respond: async () =>
        Response.json({ error: { message: "quota dépassé" } }, { status: 429 }),
      failureReason: "HTTP_429",
      detail: expect.stringContaining("quota dépassé"),
    },
    {
      cas: "la cause d'une connexion coupée",
      respond: async () => stream([fragment("1,2")], "broken"),
      failureReason: "UNKNOWN",
      detail: expect.stringContaining("coupure"),
    },
    {
      cas: "une réponse courte en entier",
      respond: async () => stream(answer("Je ne peux pas y répondre.")),
      failureReason: "UNEXPECTED_OUTPUT",
      detail: "26 caractères reçus : Je ne peux pas y répondre.",
    },
    {
      cas: "le début et la fin d'une réponse longue",
      respond: async () =>
        stream(answer(`${"a".repeat(150)}${"b".repeat(150)}`)),
      failureReason: "UNEXPECTED_OUTPUT",
      detail: `300 caractères reçus : ${"a".repeat(100)} … ${"b".repeat(100)}`,
    },
  ])("journalise $cas", async ({ respond, failureReason, detail }) => {
    // Given
    stubApi(respond);

    // When
    await new SondeAlbert().measure({ timeoutMs: 200 });

    // Then
    expect(vi.mocked(logger.warn).mock.calls).toEqual([
      [
        {
          categorie: "albert",
          source: "SondeAlbert",
          failureReason,
          detail,
        },
        "Sonde Albert en échec",
      ],
    ]);
  });

  it("ne journalise rien quand la réponse est exacte", async () => {
    // Given
    stubApi(async () =>
      stream(answer(numbers({ count: 300, separator: "," }))),
    );

    // When
    await new SondeAlbert().measure();

    // Then
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
