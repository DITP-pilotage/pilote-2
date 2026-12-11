import { configuration } from "@/config";
import {
  dateExpirationDuCode,
  deciderEnvoi,
  DUREE_VALIDITE_CODE_EN_MINUTES,
  empreinteDuCode,
  genererCode,
} from "@/server/authentification/domain/codeVerificationConnexion";
import type { Inject } from "@/server/authentification/module";
import { logger } from "@/server/framework/logger";

export type ResultatEnvoiCode =
  | "envoye"
  | "trop_tot"
  | "plafond_atteint"
  | "destinataire_inconnu"
  | "echec_envoi";

export class EnvoyerCodeVerificationConnexionUseCase {
  constructor(
    private readonly dependencies: Inject<
      "codeVerificationConnexionRepository" | "emailManager"
    >,
  ) {}

  async execute({
    sessionId,
    email,
    maintenant,
  }: {
    sessionId: string;
    email: string;
    maintenant: Date;
  }): Promise<ResultatEnvoiCode> {
    const { codeVerificationConnexionRepository, emailManager } =
      this.dependencies;

    const destinataire =
      await codeVerificationConnexionRepository.recupererDestinataire({
        email,
      });
    if (!destinataire) {
      return "destinataire_inconnu";
    }

    const dernierCode =
      await codeVerificationConnexionRepository.recupererLeDernier({
        sessionId,
      });
    const decision = deciderEnvoi({
      nombreEnvois: await codeVerificationConnexionRepository.compterLesEnvois({
        sessionId,
      }),
      dateDernierEnvoi: dernierCode?.dateEnvoi ?? null,
      maintenant,
    });
    if (decision !== "autorise") {
      return decision;
    }

    const code = genererCode();
    await codeVerificationConnexionRepository.creer({
      sessionId,
      utilisateurId: destinataire.utilisateurId,
      empreinte: empreinteDuCode({
        code,
        sessionId,
        secret: configuration().nextAuth.secret,
      }),
      dateEnvoi: maintenant,
      dateExpiration: dateExpirationDuCode({ dateEnvoi: maintenant }),
    });

    try {
      await emailManager.sendTransactionalEmail(
        [{ email: destinataire.email }],
        configuration().brevo.templateIdCodeVerificationConnexion,
        {
          PRENOM: destinataire.prenom,
          CODE: code,
          DUREE_VALIDITE_MINUTES: DUREE_VALIDITE_CODE_EN_MINUTES,
        },
      );
    } catch (error) {
      logger.error(
        {
          categorie: "auth",
          source: "EnvoyerCodeVerificationConnexionUseCase",
          utilisateurId: destinataire.utilisateurId,
          errorMessage: (error as Error).message,
        },
        "Échec de l'envoi du code de vérification",
      );
      return "echec_envoi";
    }

    logger.info(
      {
        categorie: "auth",
        source: "EnvoyerCodeVerificationConnexionUseCase",
        utilisateurId: destinataire.utilisateurId,
      },
      "Code de vérification envoyé",
    );
    return "envoye";
  }
}
