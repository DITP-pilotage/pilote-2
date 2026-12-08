import { MettreAJourLaDerniereConnexionUseCase } from "@/server/gestion-utilisateur/usecases/MettreAJourLaDerniereConnexionUseCase";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";

describe("MettreAJourLaDerniereConnexionUseCase", () => {
  let useCase: MettreAJourLaDerniereConnexionUseCase;
  const prismaPilote = new PrismaPilote();

  beforeEach(() => {
    useCase = new MettreAJourLaDerniereConnexionUseCase({
      prisma: prismaPilote,
    });
  });

  it(
    "enregistre la date et le provider de la connexion",
    createIntegrationTest(async () => {
      // Given
      await fixtures.utilisateur({ email: "agent.trace@exemple.gouv.fr" });

      // When
      await useCase.execute({
        email: "agent.trace@exemple.gouv.fr",
        date: new Date("2026-09-08T10:00:00Z"),
        provider: "proconnect",
      });

      // Then
      const utilisateurs = await prismaPilote
        .getInstance()
        .utilisateur.findMany({
          where: { email: "agent.trace@exemple.gouv.fr" },
        });
      expect(utilisateurs).toEqual([
        expect.objectContaining({
          email: "agent.trace@exemple.gouv.fr",
          date_derniere_connexion: new Date("2026-09-08T10:00:00Z"),
          dernier_provider_connexion: "proconnect",
        }),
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
          date: new Date("2026-09-08T12:00:00Z"),
          provider: "proconnect",
        }),
      ).resolves.toBeUndefined();
    }),
  );

  it(
    "écrase le provider précédent à la connexion suivante",
    createIntegrationTest(async () => {
      // Given
      await fixtures.utilisateur({
        email: "agent.bascule@exemple.gouv.fr",
        dernier_provider_connexion: "keycloak",
      });

      // When
      await useCase.execute({
        email: "agent.bascule@exemple.gouv.fr",
        date: new Date("2026-09-08T11:00:00Z"),
        provider: "proconnect",
      });

      // Then
      const utilisateurs = await prismaPilote
        .getInstance()
        .utilisateur.findMany({
          where: { email: "agent.bascule@exemple.gouv.fr" },
        });
      expect(utilisateurs).toEqual([
        expect.objectContaining({
          dernier_provider_connexion: "proconnect",
        }),
      ]);
    }),
  );

  const lireDatePremiereConnexionProConnect = (email: string) =>
    prismaPilote.getInstance().utilisateur.findMany({
      where: { email },
      select: { date_premiere_connexion_proconnect: true },
    });

  it(
    "date la première connexion ProConnect",
    createIntegrationTest(async () => {
      // Given
      await fixtures.utilisateur({ email: "agent.premiere@exemple.gouv.fr" });

      // When
      await useCase.execute({
        // Casse et espaces telles que transmises par le fournisseur d'identité
        email: " Agent.Premiere@Exemple.gouv.fr ",
        date: new Date("2026-12-10T09:00:00Z"),
        provider: "proconnect",
      });

      // Then
      expect(
        await lireDatePremiereConnexionProConnect(
          "agent.premiere@exemple.gouv.fr",
        ),
      ).toEqual([
        {
          date_premiere_connexion_proconnect: new Date("2026-12-10T09:00:00Z"),
        },
      ]);
    }),
  );

  it(
    "conserve la date de la première connexion ProConnect",
    createIntegrationTest(async () => {
      // Given
      await fixtures.utilisateur({
        email: "agent.fidele@exemple.gouv.fr",
        date_premiere_connexion_proconnect: new Date("2026-12-10T09:00:00Z"),
      });

      // When
      await useCase.execute({
        email: "agent.fidele@exemple.gouv.fr",
        date: new Date("2026-12-11T09:00:00Z"),
        provider: "proconnect",
      });

      // Then
      expect(
        await lireDatePremiereConnexionProConnect(
          "agent.fidele@exemple.gouv.fr",
        ),
      ).toEqual([
        {
          date_premiere_connexion_proconnect: new Date("2026-12-10T09:00:00Z"),
        },
      ]);
    }),
  );

  it(
    "une connexion Keycloak ne date pas de connexion ProConnect",
    createIntegrationTest(async () => {
      // Given
      await fixtures.utilisateur({ email: "agent.keycloak@exemple.gouv.fr" });

      // When
      await useCase.execute({
        email: "agent.keycloak@exemple.gouv.fr",
        date: new Date("2026-12-10T09:00:00Z"),
        provider: "keycloak",
      });

      // Then
      expect(
        await lireDatePremiereConnexionProConnect(
          "agent.keycloak@exemple.gouv.fr",
        ),
      ).toEqual([{ date_premiere_connexion_proconnect: null }]);
    }),
  );

  it(
    "une connexion Keycloak conserve la date de connexion ProConnect",
    createIntegrationTest(async () => {
      // Given
      await fixtures.utilisateur({
        email: "agent.retour@exemple.gouv.fr",
        date_premiere_connexion_proconnect: new Date("2026-12-10T09:00:00Z"),
      });

      // When
      await useCase.execute({
        email: "agent.retour@exemple.gouv.fr",
        date: new Date("2026-12-11T09:00:00Z"),
        provider: "keycloak",
      });

      // Then
      expect(
        await lireDatePremiereConnexionProConnect(
          "agent.retour@exemple.gouv.fr",
        ),
      ).toEqual([
        {
          date_premiere_connexion_proconnect: new Date("2026-12-10T09:00:00Z"),
        },
      ]);
    }),
  );
});
