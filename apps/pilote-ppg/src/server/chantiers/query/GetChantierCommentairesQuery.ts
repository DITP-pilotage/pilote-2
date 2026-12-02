import { $Enums } from "@prisma/client";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";

export const typesContenuChantier = [
  "freins_a_lever",
  "actions_a_venir",
  "actions_a_valoriser",
  "autres_resultats_obtenus_non_correles_aux_indicateurs",
  "decision_strategique",
  "commentaires_sur_les_donnees",
  "autres_resultats_obtenus",
  "synthese_des_resultats",
] as const;
export type TypeContenuChantier = (typeof typesContenuChantier)[number];

export const typesContenuChantierNationaux: TypeContenuChantier[] = [
  "freins_a_lever",
  "actions_a_venir",
  "actions_a_valoriser",
  "autres_resultats_obtenus_non_correles_aux_indicateurs",
  "decision_strategique",
];
const TYPES_TERRITORIAUX: TypeContenuChantier[] = [
  "commentaires_sur_les_donnees",
  "autres_resultats_obtenus",
];

const TERRITOIRE_NATIONAL = "NAT-FR";

export function getTypesContenuChantierPourTerritoire({
  types,
  territoireCode,
}: {
  types: TypeContenuChantier[];
  territoireCode: string;
}): TypeContenuChantier[] {
  const typesExclusDeLaMaille =
    territoireCode === TERRITOIRE_NATIONAL
      ? TYPES_TERRITORIAUX
      : typesContenuChantierNationaux;

  return types.filter((type) => !typesExclusDeLaMaille.includes(type));
}

function getTypesNationauxDemandes(
  types: TypeContenuChantier[],
): TypeContenuChantier[] {
  return types.filter((type) => typesContenuChantierNationaux.includes(type));
}

export type GetChantierCommentairesResult = {
  territoire_code: string;
  territoire_nom: string;
  chantier_id: string;
  commentaires: {
    id: string;
    date_publication: string;
    contenu: string;
    type: string;
    auteur_creation_id: string;
    auteur_modification_id: string;
  }[];
};

export type GetChantierCommentairesQueryResult = {
  resultats: GetChantierCommentairesResult[];
  types_non_accessibles: TypeContenuChantier[];
  /** Les types interrogés, sur le territoire puis au national, même sans commentaire. */
  types_consultes: TypeContenuChantier[];
};

type TerritoireRead = {
  territoireCode: string;
  types: TypeContenuChantier[];
};

const estTypeDeCommentaire = (type: TypeContenuChantier) =>
  type !== "synthese_des_resultats" && type !== "decision_strategique";

/**
 * Ce qu'il faut lire, territoire par territoire : ses propres types, puis les
 * types nationaux sur NAT-FR, rattachés au premier territoire du périmètre.
 *
 * Les types nationaux ne sont « non accessibles » que si rien ne les lit :
 * signalés territoire par territoire, ils l'étaient aussi quand NAT-FR était
 * lu, et la réponse les disait hors du périmètre d'un profil national.
 */
function planReads({
  territoireCodes,
  types,
  inclureCommentairesNationaux,
}: {
  territoireCodes: string[];
  types: TypeContenuChantier[];
  inclureCommentairesNationaux: boolean;
}): { reads: TerritoireRead[]; typesNonAccessibles: TypeContenuChantier[] } {
  const typesNationauxDemandes = getTypesNationauxDemandes(types);
  const reads: TerritoireRead[] = [];
  const nationalRead =
    inclureCommentairesNationaux ||
    territoireCodes.includes(TERRITOIRE_NATIONAL);

  territoireCodes.forEach((territoireCode, index) => {
    const typesDuTerritoire = getTypesContenuChantierPourTerritoire({
      territoireCode,
      types,
    });
    if (typesDuTerritoire.length > 0) {
      reads.push({ territoireCode, types: typesDuTerritoire });
    }

    if (
      inclureCommentairesNationaux &&
      index === 0 &&
      typesNationauxDemandes.length > 0 &&
      territoireCode !== TERRITOIRE_NATIONAL
    ) {
      reads.push({
        territoireCode: TERRITOIRE_NATIONAL,
        types: typesNationauxDemandes,
      });
    }
  });

  return {
    reads,
    typesNonAccessibles:
      territoireCodes.length > 0 && !nationalRead ? typesNationauxDemandes : [],
  };
}

type CommentaireItem = GetChantierCommentairesResult["commentaires"][number];

type TerritoireItem = { territoireCode: string; item: CommentaireItem };

/** Ce qui est publié sur le chantier, pour tous les territoires lus. */
type PublishedContents = {
  nomParCode: Map<string, string>;
  commentaires: TerritoireItem[];
  syntheses: TerritoireItem[];
  /** Sans territoire : rattachées à toute lecture qui les demande. */
  decisionsStrategiques: CommentaireItem[];
};

const toItem = ({
  row,
  contenu,
  type,
}: {
  row: {
    id: string;
    date_modification: Date;
    auteur_creation_id: string;
    auteur_modification_id: string;
  };
  contenu: string;
  type: string;
}): CommentaireItem => ({
  id: row.id,
  date_publication: row.date_modification.toISOString(),
  contenu,
  type,
  auteur_creation_id: row.auteur_creation_id,
  auteur_modification_id: row.auteur_modification_id,
});

/** Les contenus d'une lecture, du plus récent au plus ancien. */
function itemsOfRead({
  read,
  published,
}: {
  read: TerritoireRead;
  published: PublishedContents;
}): CommentaireItem[] {
  const ofTerritoire = (rows: TerritoireItem[]) =>
    rows
      .filter((row) => row.territoireCode === read.territoireCode)
      .map((row) => row.item);

  return [
    ...ofTerritoire(published.commentaires).filter((item) =>
      read.types.some((type) => type === item.type),
    ),
    ...(read.types.includes("synthese_des_resultats")
      ? ofTerritoire(published.syntheses)
      : []),
    ...(read.types.includes("decision_strategique")
      ? published.decisionsStrategiques
      : []),
  ].sort((left, right) =>
    right.date_publication.localeCompare(left.date_publication),
  );
}

function territoireName({
  code,
  published,
}: {
  code: string;
  published: PublishedContents;
}): string {
  const nom = published.nomParCode.get(code);
  if (nom === undefined) throw new Error(`Territoire introuvable : ${code}`);
  return nom;
}

export class GetChantierCommentairesQuery {
  constructor(private readonly deps: { prisma: PrismaPilote }) {}

  async execute(params: {
    chantierId: string;
    territoireCode: string;
    types: TypeContenuChantier[];
    inclureCommentairesNationaux: boolean;
  }): Promise<GetChantierCommentairesQueryResult> {
    return this.executeForTerritoires({
      chantierId: params.chantierId,
      territoireCodes: [params.territoireCode],
      types: params.types,
      inclureCommentairesNationaux: params.inclureCommentairesNationaux,
    });
  }

  async executeForTerritoires(params: {
    chantierId: string;
    territoireCodes: string[];
    types: TypeContenuChantier[];
    inclureCommentairesNationaux: boolean;
  }): Promise<GetChantierCommentairesQueryResult> {
    const { reads, typesNonAccessibles } = planReads(params);
    if (reads.length === 0) {
      return {
        resultats: [],
        types_non_accessibles: typesNonAccessibles,
        types_consultes: [],
      };
    }

    const published = await this.readPublished({
      chantierId: params.chantierId,
      reads,
    });

    return {
      resultats: reads.map((read) => ({
        territoire_code: read.territoireCode,
        territoire_nom: territoireName({
          code: read.territoireCode,
          published,
        }),
        chantier_id: params.chantierId,
        commentaires: itemsOfRead({ read, published }),
      })),
      types_non_accessibles: typesNonAccessibles,
      types_consultes: [...new Set(reads.flatMap((read) => read.types))],
    };
  }

  /**
   * Une lecture par table, quel que soit le nombre de territoires. Lus un par
   * un, 19 territoires lançaient 57 requêtes d'un coup sur un pool de 8
   * connexions : dès que la base tardait plus de 5 s, celles qui attendaient
   * une connexion échouaient (« timeout exceeded when trying to connect »).
   */
  private async readPublished({
    chantierId,
    reads,
  }: {
    chantierId: string;
    reads: TerritoireRead[];
  }): Promise<PublishedContents> {
    const prisma = this.deps.prisma.getInstance();
    const codesOf = (wanted: (read: TerritoireRead) => boolean) =>
      reads.filter(wanted).map((read) => read.territoireCode);
    const codesAvecCommentaires = codesOf((read) =>
      read.types.some(estTypeDeCommentaire),
    );
    const codesAvecSynthese = codesOf((read) =>
      read.types.includes("synthese_des_resultats"),
    );
    const avecDecisionsStrategiques = reads.some((read) =>
      read.types.includes("decision_strategique"),
    );

    const [territoires, commentaires, syntheses, decisionsStrategiques] =
      await Promise.all([
        prisma.territoire.findMany({
          where: { code: { in: codesOf(() => true) } },
        }),
        codesAvecCommentaires.length > 0
          ? prisma.commentaire.findMany({
              where: {
                chantier_id: chantierId,
                territoire_code: { in: codesAvecCommentaires },
                statut: $Enums.statut_publication.PUBLIE,
                type: {
                  in: [
                    ...new Set(
                      reads.flatMap((read) =>
                        read.types.filter(estTypeDeCommentaire),
                      ),
                    ),
                  ],
                },
              },
            })
          : [],
        codesAvecSynthese.length > 0
          ? prisma.synthese_des_resultats.findMany({
              where: {
                chantier_id: chantierId,
                territoire_code: { in: codesAvecSynthese },
                statut: $Enums.statut_publication.PUBLIE,
                commentaire: { not: null },
              },
            })
          : [],
        avecDecisionsStrategiques
          ? prisma.decision_strategique.findMany({
              where: {
                chantier_id: chantierId,
                statut: $Enums.statut_publication.PUBLIE,
              },
            })
          : [],
      ]);

    return {
      nomParCode: new Map(
        territoires.map((territoire) => [territoire.code, territoire.nom]),
      ),
      commentaires: commentaires.map((commentaire) => ({
        territoireCode: commentaire.territoire_code,
        item: toItem({
          row: commentaire,
          contenu: commentaire.contenu,
          type: commentaire.type,
        }),
      })),
      syntheses: syntheses.map((synthese) => ({
        territoireCode: synthese.territoire_code,
        item: toItem({
          row: synthese,
          contenu: synthese.commentaire as string,
          type: "synthese_des_resultats",
        }),
      })),
      decisionsStrategiques: decisionsStrategiques.map((decision) =>
        toItem({
          row: decision,
          contenu: decision.contenu,
          type: "decision_strategique",
        }),
      ),
    };
  }
}
