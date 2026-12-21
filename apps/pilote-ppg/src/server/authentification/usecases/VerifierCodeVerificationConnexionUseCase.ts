import { configuration } from "@/config";
import {
  empreinteDuCode,
  ResultatVerificationCode,
  verifierCode,
} from "@/server/authentification/domain/codeVerificationConnexion";
import type { Inject } from "@/server/authentification/module";
import { logger } from "@/server/framework/logger";

export class VerifierCodeVerificationConnexionUseCase {
  constructor(
    private readonly dependencies: Inject<"codeVerificationConnexionRepository">,
  ) {}

  async execute({
    sessionId,
    codeSaisi,
    maintenant,
  }: {
    sessionId: string;
    codeSaisi: string;
    maintenant: Date;
  }): Promise<ResultatVerificationCode> {
    const { codeVerificationConnexionRepository } = this.dependencies;

    const code = await codeVerificationConnexionRepository.recupererLeDernier({
      sessionId,
    });
    const resultat = verifierCode({
      code,
      empreinteSaisie: empreinteDuCode({
        code: codeSaisi,
        sessionId,
        secret: configuration().nextAuth.secret,
      }),
      maintenant,
    });

    if (code && resultat.statut === "incorrect") {
      await codeVerificationConnexionRepository.enregistrerUneTentative({
        id: code.id,
      });
    }
    if (code && resultat.statut === "valide") {
      await codeVerificationConnexionRepository.marquerValide({
        id: code.id,
        date: maintenant,
      });
    }

    logger.info(
      {
        categorie: "auth",
        source: "VerifierCodeVerificationConnexionUseCase",
        statut: resultat.statut,
      },
      "Vérification d'un code de connexion",
    );
    return resultat;
  }
}
