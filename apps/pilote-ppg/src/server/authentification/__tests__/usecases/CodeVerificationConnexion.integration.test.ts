import { PrismaCodeVerificationConnexionRepository } from "@/server/authentification/infrastructure/adapters/PrismaCodeVerificationConnexionRepository";
import { EnvoyerCodeVerificationConnexionUseCase } from "@/server/authentification/usecases/EnvoyerCodeVerificationConnexionUseCase";
import { VerifierCodeVerificationConnexionUseCase } from "@/server/authentification/usecases/VerifierCodeVerificationConnexionUseCase";
import { EmailManager } from "@/server/framework/email";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";

const SESSION_ID = "0b7a3c9e-6a59-4c7e-9b1f-2a8d3e4f5a6b";
const EMAIL = "agent.keycloak@exemple.gouv.fr";
const ENVOI = new Date("2026-12-10T09:00:00.000Z");

describe("Code de vérification de connexion", () => {
  const prismaPilote = new PrismaPilote();
  const codeVerificationConnexionRepository =
    new PrismaCodeVerificationConnexionRepository({ prisma: prismaPilote });
  let codesEnvoyes: string[];
  let envoyer: EnvoyerCodeVerificationConnexionUseCase;
  let verifier: VerifierCodeVerificationConnexionUseCase;

  beforeEach(() => {
    codesEnvoyes = [];
    const emailManager = {
      sendTransactionalEmail: vi.fn(
        async (
          _destinataires: unknown,
          _templateId: number,
          params: object,
        ) => {
          codesEnvoyes.push((params as { CODE: string }).CODE);
        },
      ),
    } as unknown as EmailManager;
    envoyer = new EnvoyerCodeVerificationConnexionUseCase({
      codeVerificationConnexionRepository,
      emailManager,
    });
    verifier = new VerifierCodeVerificationConnexionUseCase({
      codeVerificationConnexionRepository,
    });
  });

  it(
    "valide la session avec le code reçu, une seule fois",
    createIntegrationTest(async () => {
      // Given
      await fixtures.utilisateur({ email: EMAIL });
      await envoyer.execute({
        sessionId: SESSION_ID,
        email: EMAIL,
        maintenant: ENVOI,
      });

      // When
      const premiereSaisie = await verifier.execute({
        sessionId: SESSION_ID,
        codeSaisi: codesEnvoyes[0]!,
        maintenant: new Date("2026-12-10T09:02:00.000Z"),
      });
      const secondeSaisie = await verifier.execute({
        sessionId: SESSION_ID,
        codeSaisi: codesEnvoyes[0]!,
        maintenant: new Date("2026-12-10T09:03:00.000Z"),
      });

      // Then
      expect([premiereSaisie, secondeSaisie]).toEqual([
        { statut: "valide" },
        { statut: "aucun_code" },
      ]);
      expect(
        await codeVerificationConnexionRepository.estSessionValidee({
          sessionId: SESSION_ID,
        }),
      ).toBe(true);
    }),
  );

  it(
    "compte les essais erronés jusqu'à bloquer le code",
    createIntegrationTest(async () => {
      // Given
      await fixtures.utilisateur({ email: EMAIL });
      await envoyer.execute({
        sessionId: SESSION_ID,
        email: EMAIL,
        maintenant: ENVOI,
      });
      // Un code forcément différent de celui envoyé.
      const codeErrone = codesEnvoyes[0] === "000000" ? "111111" : "000000";

      // When
      const saisies = [];
      for (let essai = 0; essai < 6; essai++) {
        saisies.push(
          await verifier.execute({
            sessionId: SESSION_ID,
            codeSaisi: essai < 5 ? codeErrone : codesEnvoyes[0]!,
            maintenant: new Date("2026-12-10T09:02:00.000Z"),
          }),
        );
      }

      // Then
      expect(saisies).toEqual([
        { statut: "incorrect", tentativesRestantes: 4 },
        { statut: "incorrect", tentativesRestantes: 3 },
        { statut: "incorrect", tentativesRestantes: 2 },
        { statut: "incorrect", tentativesRestantes: 1 },
        { statut: "incorrect", tentativesRestantes: 0 },
        { statut: "tentatives_epuisees" },
      ]);
    }),
  );

  it(
    "accepte le dernier code envoyé après un renvoi",
    createIntegrationTest(async () => {
      // Given
      await fixtures.utilisateur({ email: EMAIL });
      await envoyer.execute({
        sessionId: SESSION_ID,
        email: EMAIL,
        maintenant: ENVOI,
      });
      const renvoi = await envoyer.execute({
        sessionId: SESSION_ID,
        email: EMAIL,
        maintenant: new Date("2026-12-10T09:01:00.000Z"),
      });

      // When
      const saisieDuNouveauCode = await verifier.execute({
        sessionId: SESSION_ID,
        codeSaisi: codesEnvoyes[1]!,
        maintenant: new Date("2026-12-10T09:02:00.000Z"),
      });

      // Then
      expect(renvoi).toBe("envoye");
      expect(saisieDuNouveauCode).toEqual({ statut: "valide" });
    }),
  );
});
