import { getPrisma } from "@/server/framework/persistence/PrismaTransaction";
import { fixtures } from "@/test/fixtures";
import {
  NATIONAL_CHANTIER_ID,
  seedNationalChantier,
} from "../3.6-personnes/seedNationalChantier";

// Date fixe, comme les synthèses du monde territorial : la réponse cite
// parfois la date d'un commentaire.
const DATE_SAISIE = new Date("2026-10-06T09:00:00Z");

/** Un commentaire sur les données de la longueur de ceux de PILOTE. */
const commentaireSurLesDonnees = (rank: number) =>
  [
    `L'indicateur progresse de ${2 + (rank % 9)} points sur le trimestre, porté par l'ouverture de ${1 + (rank % 4)} nouveaux lieux d'accueil.`,
    `L'écart avec la moyenne nationale tient au calendrier de recrutement : ${4 + (rank % 6)} postes restent à pourvoir.`,
    "Les données du mois de septembre sont provisoires, la remontée des opérateurs associatifs n'étant pas achevée.",
    `Le taux de recours reste plus faible dans les communes de moins de ${1 + (rank % 3)} 000 habitants, où l'offre itinérante démarre en novembre.`,
    "La cible de fin d'année reste atteignable si les formations programmées se tiennent aux dates prévues.",
  ].join(" ");

/**
 * Le chantier national de `seedNationalChantier`, avec en plus un commentaire
 * sur les données par territoire : deux textes par territoire sur 119
 * territoires, soit l'ordre de grandeur d'un chantier commenté de PILOTE
 * (123 000 caractères en médiane sur les 101 départements, mesurés le
 * 2026-12-01).
 */
export async function seedCommentairesNombreux({
  authorId,
}: {
  authorId: string;
}) {
  await seedNationalChantier({ authorId });

  const territoires = await getPrisma().chantier_territoire.findMany({
    where: { id: NATIONAL_CHANTIER_ID, maille: { in: ["REG", "DEPT"] } },
    orderBy: { territoire_code: "asc" },
    select: { territoire_code: true, maille: true, code_insee: true },
  });

  for (const [index, territoire] of territoires.entries()) {
    await fixtures.commentaire({
      chantier_id: NATIONAL_CHANTIER_ID,
      territoire_code: territoire.territoire_code,
      maille: territoire.maille,
      code_insee: territoire.code_insee,
      type: "commentaires_sur_les_donnees",
      contenu: commentaireSurLesDonnees(index + 1),
      auteur_creation_id: authorId,
      auteur_modification_id: authorId,
      date_creation: DATE_SAISIE,
      date_modification: DATE_SAISIE,
    });
  }
}
