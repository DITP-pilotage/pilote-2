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

/**
 * Un périmètre où un résultat d'outil ne tient plus en 2 000 tokens : douze
 * chantiers en retard de plus sur la Bretagne (écarts de −11 à −22), chacun
 * avec un commentaire de synthèse de 600 caractères. L'encart de synthèse de
 * la région dépasse alors le seuil au-delà duquel ce que le modèle relit est
 * abrégé (PIL-2082). La liste des chantiers en retard, que get_chantiers
 * renvoie sans synthèse, reste en deçà.
 */
export async function seedLargeWorld({ authorId }: { authorId: string }) {
  await seedTerritoire({
    territoire: TERRITOIRES.bretagne,
    jalon: JALON_COURANT,
    chantiers: CHANTIER_IDS.map(lateChantier),
    authorId,
  });
}
