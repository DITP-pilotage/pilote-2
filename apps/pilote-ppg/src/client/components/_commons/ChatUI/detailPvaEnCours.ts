import { formaterDate } from "@/client/utils/date/date";
import { pluriel } from "@/client/utils/strings";
import type { EtatPva } from "@/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery";
import type { LignePvaDetail } from "@/server/albert/tools/sortiePvaEnCours";

export const NON_RENSEIGNE = "Non renseigné";
export const NON_RENSEIGNEE = "Non renseignée";

const JOURS_PAR_MOIS = 30;
const JOURS_PAR_AN = 365;
const MILLISECONDES_PAR_JOUR = 24 * 60 * 60 * 1000;

export const LIBELLES_ETAT: Record<EtatPva, string> = {
  EN_ATTENTE: "En attente",
  RECEPTION_ACCUSEE: "Réception accusée",
};

export const libelleChantier = (ligne: LignePvaDetail) =>
  `${ligne.chantier_id} ${ligne.chantier_nom}`;

export const libelleIndicateur = (ligne: LignePvaDetail) =>
  `${ligne.indicateur_id} ${ligne.indicateur_nom}`;

export const libelleTerritoire = (ligne: LignePvaDetail) =>
  ligne.territoire_nom_affiche;

export const dateFrancaise = (dateIso: string) =>
  formaterDate(dateIso, "DD/MM/YYYY") ?? dateIso;

export const moisAnnee = (dateIso: string) =>
  formaterDate(dateIso, "MM/YYYY") ?? dateIso;

const formatMoisAnnee = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "UTC",
  month: "short",
  year: "numeric",
});
const formatMois = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "UTC",
  month: "short",
});

/** « déc. 2025 », ou « nov. → déc. 2025 » quand les deux valeurs portent sur des mois différents. */
const moisDesValeurs = ({
  date_valeur_avancement,
  date_valeur_proposee,
}: Pick<LignePvaDetail, "date_valeur_avancement" | "date_valeur_proposee">) => {
  const proposee = new Date(date_valeur_proposee);
  if (
    !date_valeur_avancement ||
    date_valeur_avancement.slice(0, 7) === date_valeur_proposee.slice(0, 7)
  )
    return formatMoisAnnee.format(proposee);
  const avancement = new Date(date_valeur_avancement);
  const debut =
    avancement.getUTCFullYear() === proposee.getUTCFullYear()
      ? formatMois.format(avancement)
      : formatMoisAnnee.format(avancement);
  return `${debut} → ${formatMoisAnnee.format(proposee)}`;
};

/** La ligne sous les valeurs : l'unité, sauf « % » qui suit déjà les nombres, et les mois. */
export const uniteEtMois = (
  ligne: Pick<
    LignePvaDetail,
    "unite" | "date_valeur_avancement" | "date_valeur_proposee"
  >,
) => {
  const mois = moisDesValeurs(ligne);
  return ligne.unite && ligne.unite !== "%" ? `${ligne.unite} · ${mois}` : mois;
};

/** Le pied du détail : qui a proposé, quand, et l'accusé de réception s'il y en a un. */
export const phraseProposition = (ligne: LignePvaDetail) => {
  const date = dateFrancaise(ligne.date_proposition);
  const proposition = ligne.auteur
    ? `Proposée par ${ligne.auteur} le ${date}`
    : `Proposée le ${date}, auteur non renseigné`;
  return ligne.date_reception_accusee
    ? `${proposition} · réception accusée le ${dateFrancaise(ligne.date_reception_accusee)}`
    : proposition;
};

/** Le code au-dessus du nom ; celui du chantier seulement quand les lignes ne sont pas regroupées par chantier. */
export const codeIndicateur = (ligne: LignePvaDetail, avecChantier: boolean) =>
  avecChantier
    ? `${ligne.chantier_id} · ${ligne.indicateur_id}`
    : ligne.indicateur_id;

/** Le pourcentage suit la valeur ; les autres unités, souvent des phrases, passent sous les valeurs. */
export const valeurAffichee = (valeur: number, unite: string | null) =>
  `${valeur.toLocaleString("fr-FR")}${unite === "%" ? " %" : ""}`;

/** « il y a 8 mois » : en jours sous un mois, en mois sous un an, en années au-delà. */
export const anciennete = (dateIso: string, maintenant = new Date()) => {
  const format = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });
  const jours = Math.round(
    (maintenant.getTime() - new Date(dateIso).getTime()) /
      MILLISECONDES_PAR_JOUR,
  );
  if (jours < JOURS_PAR_MOIS) return format.format(-jours, "day");
  if (jours < JOURS_PAR_AN)
    return format.format(-Math.round(jours / JOURS_PAR_MOIS), "month");
  return format.format(-Math.round(jours / JOURS_PAR_AN), "year");
};

export const lienPageChantier = (ligne: LignePvaDetail) =>
  `/chantier/${ligne.chantier_id}/${ligne.territoire_code}`;

export type ColonnePva = {
  id: string;
  titre: string;
  valeur: (ligne: LignePvaDetail) => string;
};

/** Toutes les informations d'une PVA, dans l'ordre de l'export CSV. */
export const colonnesPva: ColonnePva[] = [
  { id: "chantier", titre: "Chantier", valeur: libelleChantier },
  { id: "indicateur", titre: "Indicateur", valeur: libelleIndicateur },
  { id: "territoire", titre: "Territoire", valeur: libelleTerritoire },
  {
    id: "valeur_avancement",
    titre: "Valeur d'avancement",
    valeur: (ligne) =>
      ligne.valeur_avancement === null
        ? NON_RENSEIGNEE
        : valeurAffichee(ligne.valeur_avancement, ligne.unite),
  },
  {
    id: "date_valeur_avancement",
    titre: "Date de la valeur d'avancement",
    valeur: (ligne) =>
      ligne.date_valeur_avancement
        ? moisAnnee(ligne.date_valeur_avancement)
        : NON_RENSEIGNEE,
  },
  {
    id: "valeur_proposee",
    titre: "Valeur proposée",
    valeur: (ligne) => valeurAffichee(ligne.valeur_proposee, ligne.unite),
  },
  {
    id: "date_valeur_proposee",
    titre: "Date d'application",
    valeur: (ligne) => moisAnnee(ligne.date_valeur_proposee),
  },
  {
    id: "unite",
    titre: "Unité",
    valeur: (ligne) => ligne.unite ?? NON_RENSEIGNEE,
  },
  {
    id: "date_proposition",
    titre: "Proposée le",
    valeur: (ligne) => dateFrancaise(ligne.date_proposition),
  },
  {
    id: "etat",
    titre: "État",
    valeur: (ligne) => LIBELLES_ETAT[ligne.etat],
  },
  {
    id: "date_reception_accusee",
    titre: "Réception accusée le",
    valeur: (ligne) =>
      ligne.date_reception_accusee
        ? dateFrancaise(ligne.date_reception_accusee)
        : "",
  },
  {
    id: "motif",
    titre: "Motif",
    valeur: (ligne) => ligne.motif ?? NON_RENSEIGNE,
  },
  {
    id: "source_donnee_et_methode_calcul",
    titre: "Source et méthode de calcul",
    valeur: (ligne) => ligne.source_donnee_et_methode_calcul ?? NON_RENSEIGNEE,
  },
  {
    id: "auteur",
    titre: "Auteur",
    valeur: (ligne) => ligne.auteur ?? NON_RENSEIGNE,
  },
];

/** Le libellé d'une ligne de groupe : son nom et son nombre de propositions. */
export const libelleGroupePva = ({
  colonne,
  lignes,
  avecChantier,
}: {
  colonne: string;
  lignes: LignePvaDetail[];
  avecChantier: boolean;
}): { libelle: string; details: string[] } => {
  const [premiere] = lignes;
  const propositions = pluriel(lignes.length, "proposition", "propositions");
  if (colonne === "chantier")
    return { libelle: libelleChantier(premiere), details: [propositions] };
  if (colonne === "indicateur")
    return {
      libelle: libelleIndicateur(premiere),
      details: avecChantier
        ? [premiere.chantier_id, propositions]
        : [propositions],
    };
  return { libelle: libelleTerritoire(premiere), details: [propositions] };
};
