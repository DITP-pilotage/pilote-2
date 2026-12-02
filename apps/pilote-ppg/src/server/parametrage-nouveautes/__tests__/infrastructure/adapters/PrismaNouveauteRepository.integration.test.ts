import { PrismaNouveauteRepository } from "@/server/parametrage-nouveautes/infrastructure/adapters/PrismaNouveauteRepository";
import { Nouveaute } from "@/server/parametrage-nouveautes/domain/Nouveaute";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";

import { PilotePrismaClient } from "@/server/framework/persistence/PrismaTransaction";
import { createIntegrationTest } from "@/test/createIntegrationTest";

describe("PrismaNouveauteRepository", () => {
  let prismaNouveauteRepository: PrismaNouveauteRepository;
  let prisma: PilotePrismaClient;

  beforeEach(() => {
    const prismaPilote = new PrismaPilote();
    prisma = prismaPilote.getInstance();

    prismaNouveauteRepository = new PrismaNouveauteRepository({
      prisma: prismaPilote,
    });
  });

  it(
    "Doit enregistrer une nouveauté",
    createIntegrationTest(async () => {
      // Given
      const date = new Date().toISOString();
      const nouveaute = Nouveaute.creerNouveaute({
        contenu: "Nouvelle nouveauté",
        version: "1.0.0",
        date,
      });

      // When
      await prismaNouveauteRepository.creerNouveaute(nouveaute);

      // Then
      const nouveautes = await prisma.nouveaute.findMany();
      expect(nouveautes).toHaveLength(1);
      expect(nouveautes[0].contenu).toBe("Nouvelle nouveauté");
      expect(nouveautes[0].version).toBe("1.0.0");
      expect(nouveautes[0].date).toBe(date);
    }),
  );

  it(
    "Doit lister les nouveautés",
    createIntegrationTest(async () => {
      // Given
      const date = new Date().toISOString();
      const nouveaute = Nouveaute.creerNouveaute({
        contenu: "Nouvelle nouveauté",
        version: "1.0.0",
        date,
      });
      await prismaNouveauteRepository.creerNouveaute(nouveaute);

      const date2 = new Date().toISOString();
      const nouveaute2 = Nouveaute.creerNouveaute({
        contenu: "Nouvelle nouveauté 2",
        version: "1.0.1",
        date: date2,
      });
      await prismaNouveauteRepository.creerNouveaute(nouveaute2);

      // When
      const nouveautes = await prismaNouveauteRepository.listerNouveautes();

      // Then
      expect(nouveautes).toHaveLength(2);
      expect(nouveautes[0].contenu).toBe("Nouvelle nouveauté 2");
      expect(nouveautes[0].version).toBe("1.0.1");
      expect(nouveautes[0].date).toBe(date2);
      expect(nouveautes[1].contenu).toBe("Nouvelle nouveauté");
      expect(nouveautes[1].version).toBe("1.0.0");
      expect(nouveautes[1].date).toBe(date);
    }),
  );

  it(
    "Doit modifier une nouveauté",
    createIntegrationTest(async () => {
      // Given
      const date = new Date().toISOString();
      const nouveaute = Nouveaute.creerNouveaute({
        contenu: "Nouvelle nouveauté",
        version: "1.0.0",
        date,
      });
      await prismaNouveauteRepository.creerNouveaute(nouveaute);

      // When
      const nouveauteModifiée = Nouveaute.creerNouveaute({
        id: nouveaute.id,
        contenu: "Nouvelle nouveauté modifiée",
        version: "1.0.1",
        date: date,
      });
      await prismaNouveauteRepository.modifier(nouveauteModifiée);

      // Then
      const nouveautes = await prisma.nouveaute.findMany();
      expect(nouveautes).toHaveLength(1);
      expect(nouveautes[0].contenu).toBe("Nouvelle nouveauté modifiée");
      expect(nouveautes[0].version).toBe("1.0.1");
      expect(nouveautes[0].date).toBe(date);
    }),
  );

  it(
    "Doit enregistrer et relire la version Albert",
    createIntegrationTest(async () => {
      // Given
      const nouveaute = Nouveaute.creerNouveaute({
        contenu: "Nouvelle nouveauté",
        version: "1.0.0",
        date: "2026-12-02",
        versionAlbert: "0.5.0",
      });

      // When
      await prismaNouveauteRepository.creerNouveaute(nouveaute);

      // Then
      const nouveautes = await prismaNouveauteRepository.listerNouveautes();
      expect(nouveautes.map((item) => item.versionAlbert)).toEqual(["0.5.0"]);
    }),
  );

  describe("recupererDerniereVersionAlbert", () => {
    const creer = ({
      dateCreation,
      versionAlbert,
    }: {
      dateCreation: string;
      versionAlbert: string | null;
    }) =>
      prismaNouveauteRepository.creerNouveaute(
        Nouveaute.creerNouveaute({
          contenu: "Contenu",
          version: "1.0.0",
          date: "2026-12-02",
          dateCreation: new Date(dateCreation),
          versionAlbert,
        }),
      );

    it(
      "Doit renvoyer la version Albert de la dernière nouveauté créée qui en a une",
      createIntegrationTest(async () => {
        // Given
        await creer({ dateCreation: "2026-11-01", versionAlbert: "0.4.0" });
        await creer({ dateCreation: "2026-11-15", versionAlbert: "0.5.0" });
        await creer({ dateCreation: "2026-12-01", versionAlbert: null });

        // When
        const version =
          await prismaNouveauteRepository.recupererDerniereVersionAlbert();

        // Then
        expect(version).toBe("0.5.0");
      }),
    );

    it(
      "Doit renvoyer null si aucune nouveauté n'a de version Albert",
      createIntegrationTest(async () => {
        // Given
        await creer({ dateCreation: "2026-11-01", versionAlbert: null });

        // When
        const version =
          await prismaNouveauteRepository.recupererDerniereVersionAlbert();

        // Then
        expect(version).toBeNull();
      }),
    );
  });
});
