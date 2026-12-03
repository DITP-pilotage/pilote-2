import type { $Enums, Prisma } from "@prisma/client";
import type { Inject } from "@/server/chantiers/module";
import { toISODate } from "@/server/app/domain/Dates";
import {
  PROPOSITION_TYPES_EVENEMENT,
  PROPOSITION_TYPES_EVENEMENT_CONTENU,
  PROPOSITION_TYPES_EVENEMENT_EN_COURS,
} from "@/server/indicateur-territoire-valeur-evenement/domain/TypeEvenement";
import {
  derniereValeurSelect,
  indicateursPubliesWhere,
} from "./indicateurNonAJour";

export type EtatPva = "EN_ATTENTE" | "RECEPTION_ACCUSEE";

/** Une proposition de valeur d'avancement en attente de décision : un flux indicateur × territoire × date de valeur. */
export type LignePvaEnCours = {
  chantierId: string;
  chantierNom: string;
  indicateurId: string;
  indicateurNom: string;
  unite: string | null;
  maille: $Enums.Maille;
  territoireCode: string;
  /** Le libellé des écrans PILOTE (« 29 - Finistère »). */
  territoireNomAffiche: string;
  /** Au dernier jalon : la dernière valeur connue. */
  valeurAvancement: number | null;
  dateValeurAvancement: string | null;
  valeurProposee: number;
  /** Le mois auquel la proposition s'applique. */
  dateValeurProposee: string;
  dateProposition: string;
  etat: EtatPva;
  dateReceptionAccusee: string | null;
  motif: string | null;
  sourceDonneeEtMethodeCalcul: string | null;
  /** « Prénom Nom », comme PILOTE : jamais transmis au modèle. */
  auteur: string | null;
};

const includeEvenement = {
  auteur: { select: { prenom: true, nom: true } },
  indicateur_territoire: {
    include: {
      territoire: true,
      indicateur_identite: { include: { chantier_identite: true } },
      indicateur_territoire_jalon: derniereValeurSelect,
    },
  },
} satisfies Prisma.indicateur_territoire_valeur_evenementInclude;

type Evenement = Prisma.indicateur_territoire_valeur_evenementGetPayload<{
  include: typeof includeEvenement;
}>;
type EvenementAvecValeur = Evenement & { valeur: number };

type DonneesProposition = {
  motif?: string;
  source_donnee_methode_calcul?: string;
} | null;

/** `dernier` décide de l'état ; `contenu`, la dernière création ou modification, porte la proposition. */
function toApiModel({
  dernier,
  contenu,
}: {
  dernier: Evenement;
  contenu: EvenementAvecValeur;
}): LignePvaEnCours {
  const indicateurTerritoire = contenu.indicateur_territoire;
  const identite = indicateurTerritoire.indicateur_identite;
  const derniereValeur = indicateurTerritoire.indicateur_territoire_jalon.at(0);
  const donnees = contenu.donnees_complementaires as DonneesProposition;
  const receptionAccusee =
    dernier.type_evenement === "PROPOSITION_VALEUR_ACCUSEE_RECEPTION";
  return {
    chantierId: identite.chantier_identite.id,
    chantierNom: identite.chantier_identite.nom,
    indicateurId: contenu.indic_id,
    indicateurNom: identite.nom,
    unite: identite.unite_mesure,
    maille: indicateurTerritoire.maille,
    territoireCode: contenu.territoire_code,
    territoireNomAffiche: indicateurTerritoire.territoire.nom_affiche,
    valeurAvancement: derniereValeur?.valeur_actuelle ?? null,
    dateValeurAvancement: derniereValeur?.date_valeur_actuelle
      ? toISODate(derniereValeur.date_valeur_actuelle)
      : null,
    valeurProposee: contenu.valeur,
    dateValeurProposee: toISODate(contenu.date_valeur),
    dateProposition: toISODate(contenu.date_creation),
    etat: receptionAccusee ? "RECEPTION_ACCUSEE" : "EN_ATTENTE",
    dateReceptionAccusee: receptionAccusee
      ? toISODate(dernier.date_creation)
      : null,
    motif: donnees?.motif || null,
    sourceDonneeEtMethodeCalcul: donnees?.source_donnee_methode_calcul || null,
    auteur: `${contenu.auteur.prenom} ${contenu.auteur.nom}`,
  };
}

/**
 * Les PVA en cours, avec la règle du modèle dbt `int_propositions_valeurs` qui
 * alimente le signalement : par flux indicateur × territoire × date de valeur,
 * le dernier événement de proposition (par `ordre`) décide si elle est en cours.
 */
export class GetPvaEnCoursQuery {
  constructor(private readonly deps: Inject<"prisma">) {}

  async execute(params: {
    chantierIds: string[];
    territoireCodes: string[];
    indicateurIds?: string[];
  }): Promise<LignePvaEnCours[]> {
    const evenements = await this.deps.prisma
      .getInstance()
      .indicateur_territoire_valeur_evenement.findMany({
        where: {
          type_evenement: { in: [...PROPOSITION_TYPES_EVENEMENT] },
          indicateur_territoire: {
            AND: [indicateursPubliesWhere(params), { est_applicable: true }],
          },
        },
        // Le tri du tableau : chantier, indicateur, territoire, date de valeur.
        orderBy: [
          { indicateur_territoire: { chantier_id: "asc" } },
          { indic_id: "asc" },
          { territoire_code: "asc" },
          { date_valeur: "asc" },
          { ordre: "desc" },
        ],
        include: includeEvenement,
      });

    const flux = Map.groupBy(
      evenements,
      (evenement) =>
        `${evenement.indic_id}|${evenement.territoire_code}|${toISODate(evenement.date_valeur)}`,
    );

    return [...flux.values()].flatMap((evenementsDuFlux) => {
      const [dernier] = evenementsDuFlux;
      const contenu = evenementsDuFlux.find(
        (evenement): evenement is EvenementAvecValeur =>
          PROPOSITION_TYPES_EVENEMENT_CONTENU.includes(
            evenement.type_evenement,
          ) && evenement.valeur !== null,
      );
      if (
        !dernier ||
        !contenu ||
        !PROPOSITION_TYPES_EVENEMENT_EN_COURS.includes(dernier.type_evenement)
      ) {
        return [];
      }
      return [toApiModel({ dernier, contenu })];
    });
  }
}
