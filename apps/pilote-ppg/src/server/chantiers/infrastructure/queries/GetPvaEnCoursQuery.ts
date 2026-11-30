import type { $Enums } from "@prisma/client";
import type { Inject } from "@/server/chantiers/module";
import { toISODate } from "@/server/app/domain/Dates";
import { indicateursPubliesWhere } from "./indicateurNonAJour";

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
  /** Au jalon demandé. */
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

const TYPES_PROPOSITION: $Enums.type_evenement[] = [
  "PROPOSITION_VALEUR_CREEE",
  "PROPOSITION_VALEUR_MODIFIEE",
  "PROPOSITION_VALEUR_SUPPRIMEE",
  "PROPOSITION_VALEUR_REFUSEE",
  "PROPOSITION_VALEUR_ACCUSEE_RECEPTION",
  "PROPOSITION_VALEUR_ACCEPTEE",
  "PROPOSITION_VALEUR_IGNOREE_VALEUR_MODIFIEE",
  "PROPOSITION_VALEUR_IGNOREE_VALEUR_HISTORISEE",
  "PROPOSITION_VALEUR_ACCEPTEE_AVEC_MODIFICATION",
];

/** Les derniers événements qui laissent une proposition en attente de décision. */
const TYPES_EN_COURS: $Enums.type_evenement[] = [
  "PROPOSITION_VALEUR_CREEE",
  "PROPOSITION_VALEUR_MODIFIEE",
  "PROPOSITION_VALEUR_ACCUSEE_RECEPTION",
];

/** Les événements qui portent le contenu d'une proposition : valeur, motif, source, auteur. */
const TYPES_CONTENU: $Enums.type_evenement[] = [
  "PROPOSITION_VALEUR_CREEE",
  "PROPOSITION_VALEUR_MODIFIEE",
];

const comparer = (gauche: string, droite: string) =>
  gauche < droite ? -1 : gauche > droite ? 1 : 0;

const texteOuNull = (valeur: unknown): string | null =>
  typeof valeur === "string" && valeur.trim().length > 0 ? valeur : null;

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
    jalon: number;
  }): Promise<LignePvaEnCours[]> {
    const evenements = await this.deps.prisma
      .getInstance()
      .indicateur_territoire_valeur_evenement.findMany({
        where: {
          type_evenement: { in: TYPES_PROPOSITION },
          indicateur_territoire: {
            AND: [indicateursPubliesWhere(params), { est_applicable: true }],
          },
        },
        orderBy: [
          { indic_id: "asc" },
          { territoire_code: "asc" },
          { date_valeur: "asc" },
          { ordre: "desc" },
        ],
        select: {
          indic_id: true,
          territoire_code: true,
          date_valeur: true,
          type_evenement: true,
          valeur: true,
          donnees_complementaires: true,
          date_creation: true,
          auteur: { select: { prenom: true, nom: true } },
          indicateur_territoire: {
            select: {
              maille: true,
              territoire: { select: { nom_affiche: true } },
              indicateur_identite: {
                select: {
                  nom: true,
                  unite_mesure: true,
                  chantier_identite: { select: { id: true, nom: true } },
                },
              },
              indicateur_territoire_jalon: {
                where: { jalon: params.jalon },
                select: { valeur_actuelle: true, date_valeur_actuelle: true },
              },
            },
          },
        },
      });

    const flux = Map.groupBy(
      evenements,
      (evenement) =>
        `${evenement.indic_id}|${evenement.territoire_code}|${toISODate(evenement.date_valeur)}`,
    );

    return [...flux.values()]
      .flatMap((evenementsDuFlux): LignePvaEnCours[] => {
        const [dernier] = evenementsDuFlux;
        const contenu = evenementsDuFlux.find((evenement) =>
          TYPES_CONTENU.includes(evenement.type_evenement),
        );
        if (
          !dernier ||
          !TYPES_EN_COURS.includes(dernier.type_evenement) ||
          !contenu ||
          contenu.valeur === null
        ) {
          return [];
        }
        const indicateurTerritoire = contenu.indicateur_territoire;
        const identite = indicateurTerritoire.indicateur_identite;
        const jalon = indicateurTerritoire.indicateur_territoire_jalon[0];
        const donnees = (contenu.donnees_complementaires ?? {}) as Record<
          string,
          unknown
        >;
        const receptionAccusee =
          dernier.type_evenement === "PROPOSITION_VALEUR_ACCUSEE_RECEPTION";
        return [
          {
            chantierId: identite.chantier_identite.id,
            chantierNom: identite.chantier_identite.nom,
            indicateurId: contenu.indic_id,
            indicateurNom: identite.nom,
            unite: identite.unite_mesure,
            maille: indicateurTerritoire.maille,
            territoireCode: contenu.territoire_code,
            territoireNomAffiche: indicateurTerritoire.territoire.nom_affiche,
            valeurAvancement: jalon?.valeur_actuelle ?? null,
            dateValeurAvancement: jalon?.date_valeur_actuelle
              ? toISODate(jalon.date_valeur_actuelle)
              : null,
            valeurProposee: contenu.valeur,
            dateValeurProposee: toISODate(contenu.date_valeur),
            dateProposition: toISODate(contenu.date_creation),
            etat: receptionAccusee ? "RECEPTION_ACCUSEE" : "EN_ATTENTE",
            dateReceptionAccusee: receptionAccusee
              ? toISODate(dernier.date_creation)
              : null,
            motif: texteOuNull(donnees.motif),
            sourceDonneeEtMethodeCalcul: texteOuNull(
              donnees.source_donnee_methode_calcul,
            ),
            auteur: `${contenu.auteur.prenom} ${contenu.auteur.nom}`,
          },
        ];
      })
      .sort(
        (gauche, droite) =>
          comparer(gauche.chantierId, droite.chantierId) ||
          comparer(gauche.indicateurId, droite.indicateurId) ||
          comparer(gauche.territoireCode, droite.territoireCode) ||
          comparer(gauche.dateValeurProposee, droite.dateValeurProposee),
      );
  }
}
