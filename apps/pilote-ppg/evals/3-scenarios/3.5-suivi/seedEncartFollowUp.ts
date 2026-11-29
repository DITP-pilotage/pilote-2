import { getPrisma } from "@/server/framework/persistence/PrismaTransaction";

const CHANTIER = { chantier_id: "CH-005", territoire_code: "REG-53" };

const SYNTHESE_LONGUE = [
  "Deux postes d'urgentistes restent vacants à Brest et Quimper.",
  "Le délai médian de passage remonte à 4 h 10 au premier semestre, malgré la régulation téléphonique mise en place en mars.",
  "La fermeture nocturne du service de Carhaix reporte environ 900 passages par mois sur Quimper.",
  "Le plan de recrutement prévoit quatre arrivées d'ici février, dont deux praticiens à diplôme hors Union européenne en attente d'autorisation.",
  "Les maisons médicales de garde de Lorient et de Saint-Brieuc ouvrent le samedi depuis septembre.",
  "L'agence régionale de santé finance 12 lits d'aval supplémentaires à Rennes jusqu'en avril.",
  "Le comité de suivi du 14 octobre a retenu un objectif intermédiaire de 3 h 30 pour la fin de l'année.",
].join(" ");

const COMMENTAIRE_DONNEES_LONG = [
  "La hausse du délai au premier semestre s'explique par la fermeture estivale de deux lignes de SMUR.",
  "La donnée de juin est provisoire : trois établissements n'ont pas transmis leurs résumés de passage.",
  "Le changement de logiciel au centre hospitalier de Vannes a interrompu la remontée pendant cinq semaines.",
  "Les passages de moins de quinze minutes sont exclus du calcul depuis janvier, ce qui relève le délai médian d'environ huit minutes.",
  "Une donnée consolidée sera publiée après la revue qualité de novembre.",
].join(" ");

/**
 * Des commentaires longs pour CH-005 en Bretagne : l'encart n'en écrit qu'un
 * résumé, qui ne se confond plus avec le texte complet (PIL-2082). Avec les
 * commentaires de deux phrases du monde territorial, le résumé et le texte
 * étaient presque identiques.
 */
export async function seedLongComments() {
  await getPrisma().synthese_des_resultats.updateMany({
    where: CHANTIER,
    data: { commentaire: SYNTHESE_LONGUE },
  });
  await getPrisma().commentaire.updateMany({
    where: { ...CHANTIER, type: "commentaires_sur_les_donnees" },
    data: { contenu: `<p>${COMMENTAIRE_DONNEES_LONG}</p>` },
  });
}
