import { describe, expect, test } from "vitest";
import {
  buildCommentairesOverview,
  buildCommentairesOverviewMessage,
  type CommentairesOverview,
} from "@/server/albert/tools/commentairesOverview";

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

const overviewOf = ({
  parMaille,
}: {
  parMaille: { maille: string; territoires: number; commented: number }[];
}): CommentairesOverview => {
  const territoires = parMaille.reduce(
    (total, maille) => total + maille.territoires,
    0,
  );
  const commented = parMaille.reduce(
    (total, maille) => total + maille.commented,
    0,
  );
  return {
    totaux: {
      territoires,
      territoires_avec_commentaire: commented,
      territoires_sans_commentaire: territoires - commented,
    },
    par_maille: parMaille.map((maille) => ({
      maille: maille.maille,
      territoires: maille.territoires,
      territoires_avec_commentaire: maille.commented,
    })),
    par_type: [],
    territoires_sans_commentaire: [],
  };
};

describe("buildCommentairesOverviewMessage", () => {
  test("dit que le volume dépasse la limite et liste les périmètres à préciser", () => {
    // When
    const message = buildCommentairesOverviewMessage({
      overview: overviewOf({
        parMaille: [
          { maille: "département", territoires: 101, commented: 100 },
        ],
      }),
      typesCount: 3,
    });

    // Then
    expect(message).toEqual(
      [
        "**Le volume de commentaires dépasse la limite d'analyse en une seule requête.**",
        "",
        "Ce chantier comporte des commentaires sur la quasi-totalité des départements.",
        "",
        "Merci de préciser le périmètre souhaité :",
        "",
        "- une région ;",
        "- une région et ses départements ;",
        "- l'ensemble des régions ;",
        "- un ensemble de départements ;",
        "- un type de commentaire.",
      ].join("\n"),
    );
  });

  test.each([
    {
      cas: "tous les territoires commentés",
      parMaille: [{ maille: "département", territoires: 101, commented: 101 }],
      attendu:
        "Ce chantier comporte des commentaires sur tous les départements.",
    },
    {
      cas: "moins de neuf territoires sur dix commentés",
      parMaille: [{ maille: "département", territoires: 101, commented: 60 }],
      attendu:
        "Ce chantier comporte des commentaires sur 60 des 101 départements.",
    },
    {
      cas: "plusieurs mailles",
      parMaille: [
        { maille: "région", territoires: 18, commented: 18 },
        { maille: "département", territoires: 101, commented: 50 },
      ],
      attendu:
        "Ce chantier comporte des commentaires sur 68 des 119 territoires.",
    },
  ])(
    "dit sur combien de territoires portent les commentaires : $cas",
    ({ parMaille, attendu }) => {
      // When
      const message = buildCommentairesOverviewMessage({
        overview: overviewOf({ parMaille }),
        typesCount: 3,
      });

      // Then
      expect(message.split("\n\n")[1]).toEqual(attendu);
    },
  );

  test("ne propose pas l'ensemble des régions quand ce sont elles qui débordent", () => {
    // When
    const message = buildCommentairesOverviewMessage({
      overview: overviewOf({
        parMaille: [{ maille: "région", territoires: 18, commented: 18 }],
      }),
      typesCount: 3,
    });

    // Then
    expect(message).not.toContain("l'ensemble des régions");
  });

  test("ne propose pas de préciser un type quand un seul a été lu", () => {
    // When
    const message = buildCommentairesOverviewMessage({
      overview: overviewOf({
        parMaille: [
          { maille: "département", territoires: 101, commented: 101 },
        ],
      }),
      typesCount: 1,
    });

    // Then
    expect(message).toContain("- un ensemble de départements.");
    expect(message).not.toContain("un type de commentaire");
  });
});
