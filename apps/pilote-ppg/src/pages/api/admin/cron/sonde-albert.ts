import type { NextApiRequest, NextApiResponse } from "next";
import { onlyCron } from "@/server/framework/guards/onlyCron";
import { getContainer } from "@/server/dependances";
import { logger } from "@/server/framework/logger";

const LOG_CONTEXT = {
  categorie: "albert",
  source: "cron/sonde-albert",
} as const;

async function handler(_req: NextApiRequest, res: NextApiResponse) {
  try {
    const { status, durationMs, failureReason } = await getContainer("albert")
      .resolve("runLlmProbeUseCase")
      .execute();

    logger.info(
      { ...LOG_CONTEXT, status, durationMs, failureReason },
      "Sonde Albert terminée",
    );

    // Une panne d'Albert est un résultat de la sonde, pas une erreur de la route.
    return res.status(200).json({ status, durationMs, failureReason });
  } catch (error) {
    logger.error(
      LOG_CONTEXT,
      `Erreur lors de la sonde Albert : ${(error as Error).message}`,
    );

    return res.status(500).json({ error: "Internal server error" });
  }
}

export default onlyCron(handler);
