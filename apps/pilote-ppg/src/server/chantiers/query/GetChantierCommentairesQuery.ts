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

  /**
   * Une lecture par table, quel que soit le nombre de territoires. Lus un par
   * un, 19 territoires lançaient 57 requêtes d'un coup sur un pool de 8
   * connexions : dès que la base tardait plus de 5 s, celles qui attendaient
   * une connexion échouaient (« timeout exceeded when trying to connect »).
   */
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
                chantier_id: params.chantierId,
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
                chantier_id: params.chantierId,
                territoire_code: { in: codesAvecSynthese },
                statut: $Enums.statut_publication.PUBLIE,
                commentaire: { not: null },
              },
            })
          : [],
        avecDecisionsStrategiques
          ? prisma.decision_strategique.findMany({
              where: {
                chantier_id: params.chantierId,
                statut: $Enums.statut_publication.PUBLIE,
              },
            })
          : [],
      ]);

    const nomParCode = new Map(
      territoires.map((territoire) => [territoire.code, territoire.nom]),
    );

    return {
      resultats: reads.map((read) => {
        const territoireNom = nomParCode.get(read.territoireCode);
        if (territoireNom === undefined) {
          throw new Error(`Territoire introuvable : ${read.territoireCode}`);
        }

        const items: GetChantierCommentairesResult["commentaires"] = [
          ...commentaires
            .filter(
              (commentaire) =>
                commentaire.territoire_code === read.territoireCode &&
                read.types.some((type) => type === commentaire.type),
            )
            .map((commentaire) => ({
              id: commentaire.id,
              date_publication: commentaire.date_modification.toISOString(),
              contenu: commentaire.contenu,
              type: commentaire.type,
              auteur_creation_id: commentaire.auteur_creation_id,
              auteur_modification_id: commentaire.auteur_modification_id,
            })),
          ...(read.types.includes("synthese_des_resultats")
            ? syntheses.filter(
                (synthese) => synthese.territoire_code === read.territoireCode,
              )
            : []
          ).map((synthese) => ({
            id: synthese.id,
            date_publication: synthese.date_modification.toISOString(),
            contenu: synthese.commentaire as string,
            type: "synthese_des_resultats",
            auteur_creation_id: synthese.auteur_creation_id,
            auteur_modification_id: synthese.auteur_modification_id,
          })),
          ...(read.types.includes("decision_strategique")
            ? decisionsStrategiques
            : []
          ).map((decisionStrategique) => ({
            id: decisionStrategique.id,
            date_publication:
              decisionStrategique.date_modification.toISOString(),
            contenu: decisionStrategique.contenu,
            type: "decision_strategique",
            auteur_creation_id: decisionStrategique.auteur_creation_id,
            auteur_modification_id: decisionStrategique.auteur_modification_id,
          })),
        ];

        items.sort((left, right) =>
          right.date_publication.localeCompare(left.date_publication),
        );

        return {
          territoire_code: read.territoireCode,
          territoire_nom: territoireNom,
          chantier_id: params.chantierId,
          commentaires: items,
        };
      }),
      types_non_accessibles: typesNonAccessibles,
      types_consultes: [...new Set(reads.flatMap((read) => read.types))],
    };
  }
}
