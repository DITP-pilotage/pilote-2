import {
  designationMaille,
  libelleTypeCommentaire,
} from "@/server/albert/tools/libelles";
import {
  type TypeContenuChantier,
  typesContenuChantier,
} from "@/server/chantiers/query/GetChantierCommentairesQuery";

/**
 * La taille au-delà de laquelle les textes des commentaires ne sont plus
 * rendus au modèle, en caractères de JSON : 25 000 tokens environ.
 *
 * Mesuré le 2026-12-01 sur 129 chantiers : « la France et ses régions » pèse
 * 24 000 caractères en médiane et 95 000 au plus, les 101 départements
 * 123 000 en médiane et 555 000 au plus. Le seuil laisse entier tout ce que
 * l'outil rendait déjà sur une région, une région et ses départements ou la
 * France et ses régions.
 */
export const MAX_COMMENTAIRES_DETAIL_CHARS = 100_000;

export const COMMENTAIRES_OVERVIEW_INSTRUCTION =
  "Les commentaires de ce périmètre sont trop volumineux pour être lus d'un coup : tu n'en reçois aucun texte. Pour ces commentaires, écris le texte de `message` tel quel, sans rien y ajouter ni en retirer. Ne résume et n'invente aucun contenu de commentaire.";

type CommentedTerritoire = {
  territoire_code: string;
  territoire_nom: string;
  commentaires: { type: string; versions: { date_publication: string }[] }[];
};

export type CommentairesOverview = {
  totaux: {
    territoires: number;
    territoires_avec_commentaire: number;
    territoires_sans_commentaire: number;
  };
  par_maille: {
    maille: string;
    territoires: number;
    territoires_avec_commentaire: number;
  }[];
  par_type: {
    type: string;
    territoires: number;
    derniere_publication: string;
  }[];
  territoires_sans_commentaire: string[];
};

const isTypeContenuChantier = (type: string): type is TypeContenuChantier =>
  typesContenuChantier.some((known) => known === type);

const latestDate = (dates: string[]) =>
  dates.reduce((latest, date) => (date > latest ? date : latest)).slice(0, 10);

/** Ce que le modèle reçoit à la place des textes d'un périmètre trop volumineux. */
export function buildCommentairesOverview({
  resultats,
}: {
  resultats: CommentedTerritoire[];
}): CommentairesOverview {
  const commented = resultats.filter(
    (resultat) => resultat.commentaires.length > 0,
  );

  const parMaille = Map.groupBy(resultats, (resultat) =>
    designationMaille({ territoireCode: resultat.territoire_code }),
  );
  const datesParType = Map.groupBy(
    commented.flatMap((resultat) =>
      resultat.commentaires.flatMap((commentaire) =>
        commentaire.versions.slice(0, 1).map((version) => ({
          type: commentaire.type,
          date: version.date_publication,
        })),
      ),
    ),
    (publication) => publication.type,
  );

  return {
    totaux: {
      territoires: resultats.length,
      territoires_avec_commentaire: commented.length,
      territoires_sans_commentaire: resultats.length - commented.length,
    },
    par_maille: [...parMaille].map(([maille, territoires]) => ({
      maille,
      territoires: territoires.length,
      territoires_avec_commentaire: territoires.filter(
        (territoire) => territoire.commentaires.length > 0,
      ).length,
    })),
    // En libellé : le code du type, lu ici sans le texte qu'il qualifie, était
    // recopié tel quel dans la réponse (« commentaires_sur_les_données »).
    par_type: [...datesParType].map(([type, publications]) => ({
      type: isTypeContenuChantier(type)
        ? libelleTypeCommentaire({ type })
        : type,
      territoires: publications.length,
      derniere_publication: latestDate(
        publications.map((publication) => publication.date),
      ),
    })),
    territoires_sans_commentaire: resultats
      .filter((resultat) => resultat.commentaires.length === 0)
      .map((resultat) => resultat.territoire_nom),
  };
}

const MESSAGE_TITLE =
  "**Le volume de commentaires dépasse la limite d'analyse en une seule requête.**";

const ALMOST_ALL_RATIO = 0.9;

const PLURALS_MAILLE: Record<string, string> = {
  région: "régions",
  département: "départements",
};

function coverageSentence({ overview }: { overview: CommentairesOverview }) {
  const { territoires, territoires_avec_commentaire: commented } =
    overview.totaux;
  const [maille, ...otherMailles] = overview.par_maille;
  const nom =
    (otherMailles.length === 0 && PLURALS_MAILLE[maille?.maille ?? ""]) ||
    "territoires";

  if (commented === territoires) {
    return `Ce chantier comporte des commentaires sur tous les ${nom}.`;
  }
  if (commented / territoires >= ALMOST_ALL_RATIO) {
    return `Ce chantier comporte des commentaires sur la quasi-totalité des ${nom}.`;
  }
  return `Ce chantier comporte des commentaires sur ${commented} des ${territoires} ${nom}.`;
}

/**
 * Le message affiché à la place des commentaires d'un périmètre trop
 * volumineux (PIL-2104) : il ne propose que des périmètres plus petits que
 * celui qui vient de déborder.
 */
export function buildCommentairesOverviewMessage({
  overview,
  typesCount,
}: {
  overview: CommentairesOverview;
  typesCount: number;
}): string {
  const beyondRegions = overview.par_maille.some(
    ({ maille }) => maille !== "région",
  );
  const options = [
    "une région",
    "une région et ses départements",
    ...(beyondRegions ? ["l'ensemble des régions"] : []),
    "un ensemble de départements",
    ...(typesCount > 1 ? ["un type de commentaire"] : []),
  ];

  return [
    MESSAGE_TITLE,
    coverageSentence({ overview }),
    [
      "Merci de préciser le périmètre souhaité :",
      "",
      ...options.map(
        (option, index) =>
          `- ${option}${index === options.length - 1 ? "." : " ;"}`,
      ),
    ].join("\n"),
  ].join("\n\n");
}
