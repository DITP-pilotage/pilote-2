import type { NextApiRequest, NextApiResponse } from "next";
import { onlyCron } from "@/server/framework/guards/onlyCron";
import { getContainer } from "@/server/dependances";
import { logger } from "@/server/framework/logger";
import { envoieMessageTchap } from "@/server/utils/notification-tchap";
import { configuration } from "@/config";

const LOG_CONTEXT = {
  categorie: "albert",
  source: "cron/sonde-albert",
} as const;

async function handler(_req: NextApiRequest, res: NextApiResponse) {
  try {
    const { mesure, message } = await getContainer("albert")
      .resolve("runSondeAlbertUseCase")
      .execute();
    const { status, durationMs, failureReason } = mesure;

    const { scalingoEnvironment, tchap } = configuration();
    if (message !== null && scalingoEnvironment === "PROD") {
      envoieMessageTchap(
        message,
        tchap.baseUrl,
        tchap.roomIdAlbert,
        tchap.accessToken,
      );
    }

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
