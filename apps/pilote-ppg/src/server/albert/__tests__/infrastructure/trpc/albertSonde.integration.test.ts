import type { Session } from "next-auth";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { albertRouter } from "@/server/albert/infrastructure/trpc/albert";
import { ProfilEnum } from "@/shared/profil/ProfilEnum";

const REFUS = "Accès réservé aux administrateurs";
const RESET_VARIABLE = "NEXT_BD_SONDE_ALBERT_DEBUT_REFERENCE";

const callerWithProfil = (profil: string) =>
  albertRouter.createCaller({
    session: {
      user: { id: "8f1b2f0e-0000-4000-8000-000000000001" },
      profil,
    } as Session,
  });

describe("albert.sonde", () => {
  it(
    "refuse la lecture et la remise à zéro à qui n'est pas administrateur DITP",
    createIntegrationTest(async (tx) => {
      // Given
      const caller = callerWithProfil(ProfilEnum.DITP_PILOTAGE);

      // When
      const results = await Promise.allSettled([
        caller.sonde.status(),
        caller.sonde.resetReference(),
      ]);

      // Then
      expect(results).toEqual([
        {
          status: "rejected",
          reason: expect.objectContaining({ message: REFUS }),
        },
        {
          status: "rejected",
          reason: expect.objectContaining({ message: REFUS }),
        },
      ]);
      const saved = await tx.gestion_contenu.findUnique({
        where: { nom_variable_contenu: RESET_VARIABLE },
      });
      expect(saved).toEqual(null);
    }),
  );

  it(
    "enregistre la date de remise à zéro pour un administrateur DITP",
    createIntegrationTest(async (tx) => {
      // Given
      const caller = callerWithProfil(ProfilEnum.DITP_ADMIN);

      // When
      await caller.sonde.resetReference();

      // Then
      const saved = await tx.gestion_contenu.findUnique({
        where: { nom_variable_contenu: RESET_VARIABLE },
      });
      expect(saved).toEqual({
        nom_variable_contenu: RESET_VARIABLE,
        valeur_variable_contenu: expect.stringMatching(
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
        ),
      });
    }),
  );
});

describe("albert.isPerturbe", () => {
  it(
    "refuse la lecture à qui n'a pas accès à l'assistant",
    createIntegrationTest(async () => {
      // Given
      const caller = callerWithProfil(ProfilEnum.PREFET_DEPARTEMENT);

      // When
      const [result] = await Promise.allSettled([caller.isPerturbe()]);

      // Then
      expect(result).toEqual({
        status: "rejected",
        reason: expect.objectContaining({
          message: "Accès à l'assistant IA non autorisé",
        }),
      });
    }),
  );
});
