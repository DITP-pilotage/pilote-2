import { describe, expect, test } from "vitest";
import { buildCommentairesOverview } from "@/server/albert/tools/commentairesOverview";

const commentaire = ({ type, dates }: { type: string; dates: string[] }) => ({
  type,
  versions: dates.map((date_publication) => ({ date_publication })),
});

describe("buildCommentairesOverview", () => {
  test("compte les territoires commentés, par maille et par type, et nomme ceux qui ne le sont pas", () => {
    // When
    const overview = buildCommentairesOverview({
      resultats: [
        {
          territoire_code: "REG-53",
          territoire_nom: "Bretagne",
          commentaires: [
            commentaire({
              type: "synthese_des_resultats",
              dates: ["2026-09-15T10:00:00.000Z"],
            }),
          ],
        },
        {
          territoire_code: "DEPT-29",
          territoire_nom: "Finistère",
          commentaires: [
            commentaire({
              type: "synthese_des_resultats",
              dates: ["2026-11-02T08:30:00.000Z", "2026-06-01T08:30:00.000Z"],
            }),
            commentaire({
              type: "commentaires_sur_les_donnees",
              dates: ["2026-10-06T09:00:00.000Z"],
            }),
          ],
        },
        {
          territoire_code: "DEPT-35",
          territoire_nom: "Ille-et-Vilaine",
          commentaires: [],
        },
      ],
    });

    // Then
    expect(overview).toEqual({
      totaux: {
        territoires: 3,
        territoires_avec_commentaire: 2,
        territoires_sans_commentaire: 1,
      },
      par_maille: [
        { maille: "région", territoires: 1, territoires_avec_commentaire: 1 },
        {
          maille: "département",
          territoires: 2,
          territoires_avec_commentaire: 1,
        },
      ],
      par_type: [
        {
          type: "Synthèse des résultats",
          territoires: 2,
          derniere_publication: "2026-11-02",
        },
        {
          type: "Commentaires sur les données",
          territoires: 1,
          derniere_publication: "2026-10-06",
        },
      ],
      territoires_sans_commentaire: ["Ille-et-Vilaine"],
    });
  });

  test("ne compte aucun type quand aucun territoire n'est commenté", () => {
    // When
    const overview = buildCommentairesOverview({
      resultats: [
        {
          territoire_code: "NAT-FR",
          territoire_nom: "France",
          commentaires: [],
        },
      ],
    });

    // Then
    expect(overview).toEqual({
      totaux: {
        territoires: 1,
        territoires_avec_commentaire: 0,
        territoires_sans_commentaire: 1,
      },
      par_maille: [
        { maille: "national", territoires: 1, territoires_avec_commentaire: 0 },
      ],
      par_type: [],
      territoires_sans_commentaire: ["France"],
    });
  });
});
