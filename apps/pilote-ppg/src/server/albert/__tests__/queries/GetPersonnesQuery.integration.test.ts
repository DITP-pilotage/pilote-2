import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { GetPersonnesQuery } from "@/server/albert/queries/GetPersonnesQuery";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { PrismaUtilisateurRepository } from "@/server/chantiers/infrastructure/adapters/PrismaUtilisateurRepository";

const BRETAGNE = {
  territoire_code: "REG-53",
  code_insee: "53",
  maille: "REG",
  zone_id: "R53",
} as const;

const MORBIHAN = {
  territoire_code: "DEPT-56",
  code_insee: "56",
  maille: "DEPT",
  zone_id: "D56",
} as const;

const SANS_COMPTE_ID = "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f";

describe("GetPersonnesQuery", () => {
  const buildQuery = () =>
    new GetPersonnesQuery({
      prisma: new PrismaPilote(),
      utilisateurRepository: new PrismaUtilisateurRepository(),
    });

  it(
    "renvoie les directeurs de projet du chantier et, par territoire, ses responsables locaux et ses coordinateurs territoriaux, la région avant ses départements",
    createIntegrationTest(async () => {
      // Given
      const directrice = await fixtures.utilisateur();
      const responsable = await fixtures.utilisateur();
      const coordinateur = await fixtures.utilisateur();
      const chantier = await fixtures.chantierIdentite({
        nom: "Désengorger les urgences",
        directeurs_projet_ids: [directrice.id],
      });
      await fixtures.chantierTerritoire({
        id: chantier.id,
        ...MORBIHAN,
        est_applicable: true,
        responsables_locaux_ids: [responsable.id],
      });
      await fixtures.chantierTerritoire({
        id: chantier.id,
        ...BRETAGNE,
        est_applicable: false,
        coordinateurs_territoriaux_ids: [coordinateur.id],
      });

      // When
      const result = await buildQuery().execute({
        chantierIds: [chantier.id],
        territoireCodes: ["DEPT-56", "REG-53"],
      });

      // Then
      expect(result).toEqual({
        chantiers: [
          {
            id: chantier.id,
            nom: "Désengorger les urgences",
            directeursProjetIds: [directrice.id],
          },
        ],
        territoires: [
          { code: "REG-53", nom: expect.any(String), maille: "REG" },
          { code: "DEPT-56", nom: expect.any(String), maille: "DEPT" },
        ],
        affectations: [
          {
            chantierId: chantier.id,
            territoireCode: "DEPT-56",
            estApplicable: true,
            responsablesLocauxIds: [responsable.id],
            coordinateursTerritoriauxIds: [],
          },
          {
            chantierId: chantier.id,
            territoireCode: "REG-53",
            estApplicable: false,
            responsablesLocauxIds: [],
            coordinateursTerritoriauxIds: [coordinateur.id],
          },
        ],
      });
    }),
  );

  it(
    "ne renvoie que les personnes qui ont un compte, comme l'Annuaire",
    createIntegrationTest(async () => {
      // Given
      const responsable = await fixtures.utilisateur();
      const chantier = await fixtures.chantierIdentite({
        directeurs_projet_ids: [SANS_COMPTE_ID],
      });
      await fixtures.chantierTerritoire({
        id: chantier.id,
        ...BRETAGNE,
        est_applicable: true,
        responsables_locaux_ids: [SANS_COMPTE_ID, responsable.id],
        coordinateurs_territoriaux_ids: [SANS_COMPTE_ID],
      });

      // When
      const result = await buildQuery().execute({
        chantierIds: [chantier.id],
        territoireCodes: ["REG-53"],
      });

      // Then
      expect(result).toMatchObject({
        chantiers: [{ id: chantier.id, directeursProjetIds: [] }],
        affectations: [
          {
            responsablesLocauxIds: [responsable.id],
            coordinateursTerritoriauxIds: [],
          },
        ],
      });
    }),
  );

  it(
    "ignore un chantier non publié, les chantiers et les territoires non demandés",
    createIntegrationTest(async () => {
      // Given
      const responsable = await fixtures.utilisateur();
      const brouillon = await fixtures.chantierIdentite({
        statut: "BROUILLON",
      });
      const autre = await fixtures.chantierIdentite();
      const chantier = await fixtures.chantierIdentite();
      for (const { id } of [brouillon, autre, chantier]) {
        await fixtures.chantierTerritoire({
          id,
          ...BRETAGNE,
          est_applicable: true,
          responsables_locaux_ids: [responsable.id],
        });
      }
      await fixtures.chantierTerritoire({
        id: chantier.id,
        ...MORBIHAN,
        est_applicable: true,
        responsables_locaux_ids: [responsable.id],
      });

      // When
      const result = await buildQuery().execute({
        chantierIds: [chantier.id, brouillon.id],
        territoireCodes: ["REG-53"],
      });

      // Then
      expect(result).toMatchObject({
        chantiers: [{ id: chantier.id }],
        affectations: [{ chantierId: chantier.id, territoireCode: "REG-53" }],
      });
    }),
  );
});
