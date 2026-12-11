import { HistoriserLaConnexionUseCase } from "@/server/gestion-utilisateur/usecases/HistoriserLaConnexionUseCase";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";

describe("HistoriserLaConnexionUseCase", () => {
  let useCase: HistoriserLaConnexionUseCase;
  const prismaPilote = new PrismaPilote();

  beforeEach(() => {
    useCase = new HistoriserLaConnexionUseCase({
      prisma: prismaPilote,
    });
  });

  const lireHistorique = (utilisateurId: string) =>
    prismaPilote.getInstance().historique_connexion.findMany({
      where: { utilisateur_id: utilisateurId },
      orderBy: { date: "asc" },
    });

  it(
    "garde une ligne par connexion, avec sa date et son provider",
    createIntegrationTest(async () => {
      // Given
      const utilisateur = await fixtures.utilisateur({
        email: "agent.historique@exemple.gouv.fr",
      });

      // When
      await useCase.execute({
        email: "agent.historique@exemple.gouv.fr",
        date: new Date("2026-12-09T09:00:00Z"),
        provider: "keycloak",
      });
      await useCase.execute({
        // Casse et espaces telles que transmises par le fournisseur d'identité
        email: " Agent.Historique@Exemple.gouv.fr ",
        date: new Date("2026-12-10T09:00:00Z"),
        provider: "proconnect",
      });

      // Then
      expect(await lireHistorique(utilisateur.id)).toEqual([
        {
          id: expect.any(String),
          utilisateur_id: utilisateur.id,
          date: new Date("2026-12-09T09:00:00Z"),
          provider: "keycloak",
        },
        {
          id: expect.any(String),
          utilisateur_id: utilisateur.id,
          date: new Date("2026-12-10T09:00:00Z"),
          provider: "proconnect",
        },
      ]);
    }),
  );

  it(
    "n'interrompt pas la connexion quand aucun compte ne porte cet email",
    createIntegrationTest(async () => {
      // When / Then
      await expect(
        useCase.execute({
          email: "inconnu@exemple.gouv.fr",
          date: new Date("2026-12-09T09:00:00Z"),
          provider: "proconnect",
        }),
      ).resolves.toBeUndefined();
    }),
  );

  it(
    "supprime l'historique avec le compte",
    createIntegrationTest(async () => {
      // Given
      const utilisateur = await fixtures.utilisateur({
        email: "agent.supprime@exemple.gouv.fr",
      });
      await useCase.execute({
        email: "agent.supprime@exemple.gouv.fr",
        date: new Date("2026-12-09T09:00:00Z"),
        provider: "proconnect",
      });

      // When
      await prismaPilote
        .getInstance()
        .utilisateur.delete({ where: { id: utilisateur.id } });

      // Then
      expect(await lireHistorique(utilisateur.id)).toEqual([]);
    }),
  );
});
