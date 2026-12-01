import {
  codeIndicateur,
  dateFrancaise,
  LIBELLES_ETAT,
  libelleChantier,
  libelleIndicateur,
  libelleTerritoire,
  NON_RENSEIGNEE,
  uniteEtMois,
  valeurAffichee,
} from "@/components/_commons/ChatUI/detailPvaEnCours";
import type { ColonneTableauPva } from "@/components/_commons/ChatUI/useTableauPvaEnCours";
import { Badge, type BadgeVariant } from "@/components/shared/Badge";
import type { EtatPva } from "@/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery";
import type { LignePvaDetail } from "@/server/albert/tools/sortiePvaEnCours";

const VARIANTES_ETAT: Record<EtatPva, BadgeVariant> = {
  EN_ATTENTE: "warning",
  RECEPTION_ACCUSEE: "info",
};

const ValeurAvancement = ({ ligne }: { ligne: LignePvaDetail }) =>
  ligne.valeur_avancement === null ? (
    <span className="italic text-dsfr-mention-grey">{NON_RENSEIGNEE}</span>
  ) : (
    <>{valeurAffichee(ligne.valeur_avancement, ligne.unite)}</>
  );

/** Une cellule du tableau des PVA. */
export const CellulePvaEnCours = ({
  colonne,
  ligne,
  avecChantier,
}: {
  colonne: ColonneTableauPva;
  ligne: LignePvaDetail;
  avecChantier: boolean;
}) => {
  if (colonne === "indicateur")
    return (
      <span
        className="block"
        title={`${libelleChantier(ligne)} · ${libelleIndicateur(ligne)}`}
      >
        <span className="block text-xs/4 text-dsfr-mention-grey">
          {codeIndicateur(ligne, avecChantier)}
        </span>
        <span className="line-clamp-3">{ligne.indicateur_nom}</span>
      </span>
    );
  if (colonne === "territoire")
    return (
      <span className="block truncate" title={libelleTerritoire(ligne)}>
        {libelleTerritoire(ligne)}
      </span>
    );
  if (colonne === "valeurs")
    return (
      <>
        <span className="block">
          <ValeurAvancement ligne={ligne} /> →{" "}
          <b>{valeurAffichee(ligne.valeur_proposee, ligne.unite)}</b>
        </span>
        <span className="block text-xs/4 text-dsfr-mention-grey">
          {uniteEtMois(ligne)}
        </span>
      </>
    );
  if (colonne === "proposee_le") return dateFrancaise(ligne.date_proposition);
  if (colonne === "etat")
    return (
      <Badge
        className="normal-case"
        size="sm"
        variant={VARIANTES_ETAT[ligne.etat]}
      >
        {LIBELLES_ETAT[ligne.etat]}
      </Badge>
    );
  return libelleChantier(ligne);
};
