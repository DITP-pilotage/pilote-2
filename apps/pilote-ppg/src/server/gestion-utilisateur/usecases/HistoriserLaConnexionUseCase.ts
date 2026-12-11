import type { Inject } from "@/server/gestion-utilisateur/module";
import { logger } from "@/server/framework/logger";

export class HistoriserLaConnexionUseCase {
  constructor(private readonly dependencies: Inject<"prisma">) {}

  async execute({
    email,
    date,
    provider,
  }: {
    email: string;
    date: Date;
    provider: string;
  }): Promise<void> {
    const prisma = this.dependencies.prisma.getInstance();

    try {
      await prisma.historique_connexion.create({
        data: {
          date,
          provider,
          utilisateur: { connect: { email: email.trim().toLowerCase() } },
        },
      });
    } catch (error) {
      // Historiser est un effet de bord de l'authentification, pas une
      // condition de celle-ci : une erreur ne doit pas refuser l'accès.
      logger.warn(
        {
          categorie: "auth",
          source: "HistoriserLaConnexionUseCase",
          provider,
          errorMessage: (error as Error).message,
        },
        "Impossible d'historiser la connexion",
      );
    }
  }
}
