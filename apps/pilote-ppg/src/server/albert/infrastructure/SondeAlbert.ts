import { streamText } from "ai";
import { Albert, DEFAULT_MODEL } from "@/server/albert/Albert";
import {
  SONDE_TIMEOUT_MS,
  type MesureBrute,
} from "@/server/albert/domain/MesureSonde";
import { logger } from "@/server/framework/logger";

const LAST_NUMBER = 300;

/**
 * Une réponse toujours identique, donc des durées comparables, et assez longue
 * (4 s en temps normal) pour qu'une seconde d'attente réseau ne la double pas.
 */
export const SONDE_QUESTION = `Écris les nombres de 1 à ${LAST_NUMBER}, séparés par des virgules, sans rien d'autre.`;

const EXPECTED_ANSWER = Array.from(
  { length: LAST_NUMBER },
  (_, index) => index + 1,
).join(",");

/**
 * L'erreur reçue au milieu d'un flux n'est pas une `APICallError` : seul
 * `statusCode` est commun à toutes les erreurs de l'API. Une connexion coupée
 * pendant la réponse porte le statut 200 de son début : ce n'est pas lui la
 * cause.
 */
const failureReasonOf = (error: unknown): string =>
  typeof error === "object" &&
  error !== null &&
  "statusCode" in error &&
  typeof error.statusCode === "number" &&
  error.statusCode >= 400
    ? `HTTP_${error.statusCode}`
    : "UNKNOWN";

/**
 * Les messages de l'erreur et de ses causes, jamais l'objet entier : celui du
 * SDK porte la requête et les en-têtes.
 */
const describeError = (error: unknown): string =>
  error instanceof Error
    ? [
        `${error.name} : ${error.message}`,
        ...(error.cause === undefined ? [] : [describeError(error.cause)]),
      ].join(" ← ")
    : "erreur sans message";

const EXCERPT_LENGTH = 100;

const describeAnswer = (answer: string): string => {
  const excerpt =
    answer.length > 2 * EXCERPT_LENGTH
      ? `${answer.slice(0, EXCERPT_LENGTH)} … ${answer.slice(-EXCERPT_LENGTH)}`
      : answer;
  return `${answer.length} caractères reçus : ${excerpt}`;
};

/**
 * Mesure le service Albert seul : la question est posée au modèle sans le
 * prompt système du chat (qui refuserait une question sans rapport avec
 * PILOTE), sans outil, et sans écrire dans `llm_calls`.
 */
export class SondeAlbert {
  /** Ne lève jamais : tout échec est une mesure, avec sa raison. */
  async measure({
    timeoutMs = SONDE_TIMEOUT_MS,
  }: { timeoutMs?: number } = {}): Promise<MesureBrute> {
    const abortSignal = AbortSignal.timeout(timeoutMs);
    const start = performance.now();
    const elapsedMs = () => Math.round(performance.now() - start);

    let answer = "";
    let timeToFirstOutputMs: number | null = null;
    let outputTokens: number | null = null;
    let failureReason: string | null = null;
    let failureDetail: string | null = null;

    try {
      const { fullStream } = streamText({
        model: Albert.createProvider().chat(DEFAULT_MODEL),
        prompt: SONDE_QUESTION,
        temperature: 0,
        reasoning: "low",
        maxRetries: 0,
        abortSignal,
        // Sans lui, le SDK écrit l'erreur dans la console.
        onError: () => {},
      });

      for await (const part of fullStream) {
        if (part.type === "reasoning-delta" || part.type === "text-delta") {
          timeToFirstOutputMs ??= elapsedMs();
        }
        if (part.type === "text-delta") answer += part.text;
        if (part.type === "finish") {
          outputTokens = part.totalUsage.outputTokens ?? null;
        }
        if (part.type === "error") {
          failureReason = failureReasonOf(part.error);
          failureDetail = describeError(part.error);
        }
      }
    } catch (error) {
      // Une connexion coupée pendant la réponse lève ici, sans part « error ».
      failureReason = failureReasonOf(error);
      failureDetail = describeError(error);
    }

    const durationMs = elapsedMs();
    if (abortSignal.aborted) {
      failureReason = "TIMEOUT";
    } else if (
      failureReason === null &&
      answer.replace(/\s/g, "") !== EXPECTED_ANSWER
    ) {
      failureReason = "UNEXPECTED_OUTPUT";
    }

    if (failureReason !== null) {
      logger.warn(
        {
          categorie: "albert",
          source: "SondeAlbert",
          failureReason,
          detail: failureDetail ?? describeAnswer(answer),
        },
        "Sonde Albert en échec",
      );
    }

    return {
      model: DEFAULT_MODEL,
      durationMs: failureReason === null ? durationMs : null,
      timeToFirstOutputMs,
      outputTokens,
      failureReason,
    };
  }
}
