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

export const CONSIGNE_REPONSE_PVA =
  "Pour cette réponse, sur les propositions de valeur d'avancement en cours : écris deux phrases. La première donne `nombre_propositions` sur le `perimetre`, nommé avec sa tournure naturelle, comme « En Bretagne et ses départements, vous avez 10 propositions de valeur d'avancement en cours. ». La seconde renvoie au tableau affiché sous ta réponse : « Le tableau ci-dessous en donne le détail. ». N'énumère pas les chantiers ni les indicateurs concernés et ne fais pas de tableau : le tableau affiché les donne. Ajoute une phrase seulement pour `sans_proposition_en_cours` ou un champ d'accès.";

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

/**
 * Le modèle ne lit que le total : le détail, auteurs compris, reste à
 * l'interface. Le résumé est relu champ par champ, car celui d'une
 * conversation enregistrée avant porte encore le nombre par chantier.
 */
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
      perimetre: resume.perimetre,
      nombre_propositions: resume.nombre_propositions,
      ...(resume.sans_proposition_en_cours && {
        sans_proposition_en_cours: resume.sans_proposition_en_cours,
      }),
      ...(resume.nombre_propositions > 0 && { consigne: CONSIGNE_REPONSE_PVA }),
      ...champsAcces,
    },
  };
}
