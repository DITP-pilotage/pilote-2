import { createIntegrationTest } from "@/test/createIntegrationTest";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { PrismaArticleCentreAideRepository } from "@/server/parametrage-centre-aide/infrastructure/adapters/PrismaArticleCentreAideRepository";
import { GetSommaireCentreAideQuery } from "@/server/parametrage-centre-aide/queries/GetSommaireCentreAideQuery";

const PAGE_IMPORT = "0192a000-0000-7000-8000-000000000021";
const PAGE_EXPORT = "0192a000-0000-7000-8000-000000000022";
const PAGE_MASQUEE = "0192a000-0000-7000-8000-000000000023";

describe("GetSommaireCentreAideQuery", () => {
  it(
    "renvoie le contenu publié en markdown des pages visibles, dans leur ordre",
    createIntegrationTest(async (tx) => {
      // Given
      await tx.article_centre_aide.createMany({
        data: [
          {
            id: PAGE_IMPORT,
            titre: "Importer des mesures",
            contenu: "<p>Déposez le fichier.</p>",
            contenu_brouillon: "<p>Texte en cours de rédaction</p>",
            type: "PAGE",
            ordre: 1,
            est_publie: true,
          },
          {
            id: PAGE_EXPORT,
            titre: "Exporter les données",
            contenu: "<p>Cliquez sur Exporter.</p>",
            type: "PAGE",
            ordre: 2,
            est_publie: true,
          },
          {
            id: PAGE_MASQUEE,
            titre: "Ancienne procédure",
            contenu: "<p>Obsolète</p>",
            type: "PAGE",
            ordre: 3,
            est_publie: true,
            est_masque: true,
          },
        ],
      });
      const query = new GetSommaireCentreAideQuery({
        articleCentreAideRepository: new PrismaArticleCentreAideRepository({
          prisma: new PrismaPilote(),
        }),
      });

      // When
      const pages = await query.execute();

      // Then
      expect(pages).toEqual([
        {
          id: PAGE_IMPORT,
          titre: "Importer des mesures",
          chemin: [],
          intertitres: [],
          url: `/centre-aide-pilote?article=${PAGE_IMPORT}`,
          contenuMarkdown: "Déposez le fichier.",
        },
        {
          id: PAGE_EXPORT,
          titre: "Exporter les données",
          chemin: [],
          intertitres: [],
          url: `/centre-aide-pilote?article=${PAGE_EXPORT}`,
          contenuMarkdown: "Cliquez sur Exporter.",
        },
      ]);
    }),
  );
});
