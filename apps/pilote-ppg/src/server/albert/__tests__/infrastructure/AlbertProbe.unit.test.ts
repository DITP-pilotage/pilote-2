import { z } from "zod";
import {
  AlbertProbe,
  PROBE_QUESTION,
} from "@/server/albert/infrastructure/AlbertProbe";

vi.mock("@/config", () => ({
  configuration: () => ({ albert: { apiKey: "cle-de-test", devTools: false } }),
}));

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

describe("AlbertProbe", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([", ", ","])(
    "mesure une réponse exacte, séparée par « %s »",
    async (separator) => {
      // Given
      stubApi(async () => stream(answer(numbers({ count: 300, separator }))));

      // When
      const result = await new AlbertProbe().measure();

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
    await new AlbertProbe().measure();

    // Then
    const body = z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(String(fetchApi.mock.calls[0][1].body)));
    expect(body).toEqual(
      expect.objectContaining({
        model: "openweight-large",
        messages: [{ role: "user", content: PROBE_QUESTION }],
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
      const result = await new AlbertProbe().measure({ timeoutMs: 200 });

      // Then
      expect(result).toEqual(
        expect.objectContaining({ durationMs: null, failureReason }),
      );
      expect(fetchApi).toHaveBeenCalledTimes(1);
    },
  );
});
