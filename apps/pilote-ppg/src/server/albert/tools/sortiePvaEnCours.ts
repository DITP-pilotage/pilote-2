import type { $Enums } from "@prisma/client";
import type { JSONValue } from "ai";
import type { ResumePvaEnCours } from "@/server/albert/tools/resumePvaEnCours";
import type { ChampsAcces } from "@/server/albert/tools/socleValeursIndicateurs";
import type {
  EtatPva,
  LignePvaEnCours,
} from "@/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery";

/**
 * La sortie de `get_propositions_en_cours` et ce qu'en lit le modèle. Sans dépendance
 * serveur : l'interface l'importe pour afficher le tableau et la réponse brute.
 */

export const CONSIGNE_TABLEAU_PVA =
  "Le détail de chaque proposition (valeurs, dates, motif, source, auteur) est affiché dans un tableau sous ta réponse. Termine ta réponse par une phrase qui y renvoie.";

export type LignePvaDetail = {
  chantier_id: string;
  chantier_nom: string;
  indicateur_id: string;
  indicateur_nom: string;
  unite: string | null;
  maille: $Enums.Maille;
  territoire_code: string;
  territoire_nom_affiche: string;
  valeur_avancement: number | null;
  date_valeur_avancement: string | null;
  valeur_proposee: number;
  date_valeur_proposee: string;
  date_proposition: string;
  etat: EtatPva;
  date_reception_accusee: string | null;
  motif: string | null;
  source_donnee_et_methode_calcul: string | null;
  auteur: string | null;
};

export type DetailPvaEnCours = {
  perimetre: string;
  lignes: LignePvaDetail[];
};

type DonneesRenvoyees = ChampsAcces & {
  resume: ResumePvaEnCours;
  detail: DetailPvaEnCours;
};

export type GetPvaEnCoursOutput = DonneesRenvoyees | ChampsAcces;

const contientDesDonnees = (
  output: GetPvaEnCoursOutput,
): output is DonneesRenvoyees => "resume" in output;

export function versLignePvaDetail(ligne: LignePvaEnCours): LignePvaDetail {
  return {
    chantier_id: ligne.chantierId,
    chantier_nom: ligne.chantierNom,
    indicateur_id: ligne.indicateurId,
    indicateur_nom: ligne.indicateurNom,
    unite: ligne.unite,
    maille: ligne.maille,
    territoire_code: ligne.territoireCode,
    territoire_nom_affiche: ligne.territoireNomAffiche,
    valeur_avancement: ligne.valeurAvancement,
    date_valeur_avancement: ligne.dateValeurAvancement,
    valeur_proposee: ligne.valeurProposee,
    date_valeur_proposee: ligne.dateValeurProposee,
    date_proposition: ligne.dateProposition,
    etat: ligne.etat,
    date_reception_accusee: ligne.dateReceptionAccusee,
    motif: ligne.motif,
    source_donnee_et_methode_calcul: ligne.sourceDonneeEtMethodeCalcul,
    auteur: ligne.auteur,
  };
}

/** Le modèle ne lit que le résumé : le détail, auteurs compris, reste à l'interface. */
export function pvaEnCoursVersModele({
  output,
}: {
  output: GetPvaEnCoursOutput;
}): { type: "json"; value: JSONValue } {
  if (!contientDesDonnees(output)) {
    return { type: "json", value: output };
  }
  const { resume, detail: _detail, ...champsAcces } = output;
  return {
    type: "json",
    value: {
      ...resume,
      ...(resume.nombre_propositions > 0 && { consigne: CONSIGNE_TABLEAU_PVA }),
      ...champsAcces,
    },
  };
}
