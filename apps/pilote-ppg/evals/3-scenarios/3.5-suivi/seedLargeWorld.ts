import { PERSONNES } from "../../personnes";
import { seedTerritoire, type SeededChantier } from "../seedTerritoire";
import { JALON_COURANT, TERRITOIRES } from "../territoires";

const CHANTIER_IDS = [
  "CH-008",
  "CH-009",
  "CH-010",
  "CH-011",
  "CH-012",
  "CH-013",
  "CH-014",
  "CH-015",
  "CH-016",
  "CH-017",
  "CH-018",
  "CH-019",
];

/** Un commentaire de synthèse de la longueur de ceux de PILOTE, propre à chaque chantier. */
const longComment = (rank: number) =>
  [
    `Le comité de pilotage du ${rank + 2} septembre a recensé ${20 + 3 * rank} dossiers en attente d'instruction.`,
    `Le marché de prestation notifié en juin n'a démarré qu'avec ${rank + 1} semaines de décalage.`,
    `Les crédits délégués couvrent ${40 + 2 * rank} % des besoins exprimés par les opérateurs.`,
    `Le recrutement de ${rank + 1} chargés de mission est engagé, pour une prise de poste au premier trimestre.`,
    "La convention avec le conseil régional sera soumise au vote de la session de décembre.",
    `Un point d'étape est fixé au ${rank + 9} janvier avec les services de la préfecture.`,
  ].join(" ");

const lateChantier = (chantierId: string, index: number): SeededChantier => {
  const rank = index + 1;
  return {
    chantierId,
    taux: 60 - 2 * rank,
    ecart: -(10 + rank),
    meteo: rank % 4 === 0 ? "NUAGE" : "COUVERT",
    commentaireSynthese: longComment(rank),
    indicateur: {
      valeurInitiale: 100,
      valeurActuelle: 100 + 10 * rank,
      valeurCible: 400,
      tauxAvancement: 60 - 2 * rank,
    },
  };
};

/** Un commentaire sur les données de CH-012, propre à chaque territoire. */
const dataComment = ({ rank, lieu }: { rank: number; lieu: string }) =>
  [
    `${lieu}, la valeur de septembre repose sur ${12 + rank} contrats signés, contre ${9 + rank} en juin.`,
    "Deux centres de formation n'ont pas encore transmis leurs effectifs de rentrée : la donnée sera révisée en novembre.",
    `Le changement de nomenclature des diplômes au 1er juillet a retiré ${rank + 3} formations du périmètre suivi.`,
    `Les contrats rompus pendant la période d'essai sont désormais exclus, ce qui abaisse le total d'environ ${rank + 2} %.`,
    `La remontée par la plateforme régionale a été interrompue ${rank + 1} semaines cet été, après une mise à jour du logiciel.`,
    `Un rapprochement avec les données des chambres consulaires est prévu pour le comité de suivi du ${rank + 10} décembre.`,
    "Les apprentis du secteur public, comptés à part jusqu'ici, rejoignent l'indicateur au prochain jalon.",
  ].join(" ");

/** Un commentaire sur les autres résultats de CH-012, propre à chaque territoire. */
const resultsComment = ({ rank, lieu }: { rank: number; lieu: string }) =>
  [
    `${lieu}, ${30 + 5 * rank} entreprises ont accueilli un premier apprenti depuis janvier.`,
    `Le forum de l'apprentissage du ${rank + 4} octobre a réuni ${200 + 40 * rank} jeunes et ${40 + 6 * rank} employeurs.`,
    `La prime à l'embauche est versée en ${rank + 18} jours en moyenne, contre ${rank + 35} jours l'an dernier.`,
    "Trois lycées professionnels ont ouvert une section en alternance à la rentrée.",
    `Le taux de rupture des contrats en première année recule à ${20 - rank} %.`,
    `Un accompagnement des maîtres d'apprentissage est expérimenté dans ${rank + 2} bassins d'emploi.`,
    `Le service public de l'emploi a orienté ${100 + 25 * rank} demandeurs d'emploi vers une formation en alternance.`,
  ].join(" ");

/** Les commentaires longs de CH-012 sur un territoire. */
const commentsOfCh012 = ({ rank, lieu }: { rank: number; lieu: string }) => [
  {
    type: "commentaires_sur_les_donnees" as const,
    contenu: `<p>${dataComment({ rank, lieu })}</p>`,
  },
  {
    type: "autres_resultats_obtenus" as const,
    contenu: `<p>${resultsComment({ rank, lieu })}</p>`,
  },
];

const DEPARTEMENTS_BRETONS = [
  { territoire: TERRITOIRES.cotesDArmor, lieu: "Dans les Côtes-d'Armor" },
  { territoire: TERRITOIRES.finistere, lieu: "Dans le Finistère" },
  { territoire: TERRITOIRES.illeEtVilaine, lieu: "En Ille-et-Vilaine" },
  { territoire: TERRITOIRES.morbihan, lieu: "Dans le Morbihan" },
];

/** CH-012 sur un département, ni en retard ni en difficulté, avec ses commentaires longs. */
const ch012OnDepartement = ({
  rank,
  lieu,
}: {
  rank: number;
  lieu: string;
}): SeededChantier => ({
  chantierId: "CH-012",
  taux: 50,
  ecart: 0,
  meteo: "SOLEIL",
  commentaireSynthese: null,
  indicateur: {
    valeurInitiale: 100,
    valeurActuelle: 250,
    valeurCible: 400,
    tauxAvancement: 50,
  },
  commentaires: commentsOfCh012({ rank, lieu }),
});

/**
 * Un périmètre où un résultat d'outil ne tient plus en 2 000 tokens, ce
 * au-delà de quoi ce que le modèle relit est abrégé (PIL-2082) :
 * - douze chantiers en retard de plus sur la Bretagne (écarts de −11 à −22),
 *   chacun avec un commentaire de synthèse de 600 caractères, que l'encart de
 *   synthèse de la région porte ;
 * - CH-012 sur la Bretagne et ses quatre départements, avec un commentaire
 *   sur les données et un sur les autres résultats d'environ 700 caractères
 *   chacun, lus d'un seul appel. Ceux du Finistère ont leur propre auteur.
 */
export async function seedLargeWorld({ authorId }: { authorId: string }) {
  await seedTerritoire({
    territoire: TERRITOIRES.bretagne,
    jalon: JALON_COURANT,
    chantiers: CHANTIER_IDS.map(lateChantier).map((chantier) =>
      chantier.chantierId === "CH-012"
        ? {
            ...chantier,
            commentaires: commentsOfCh012({ rank: 0, lieu: "En Bretagne" }),
          }
        : chantier,
    ),
    authorId,
  });

  for (const [index, { territoire, lieu }] of DEPARTEMENTS_BRETONS.entries()) {
    await seedTerritoire({
      territoire,
      jalon: JALON_COURANT,
      chantiers: [ch012OnDepartement({ rank: index + 1, lieu })],
      authorId:
        territoire === TERRITOIRES.finistere
          ? PERSONNES.auteurCommentaire.id
          : authorId,
    });
  }
}
