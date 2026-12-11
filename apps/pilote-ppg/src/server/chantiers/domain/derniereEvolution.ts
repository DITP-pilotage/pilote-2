import { chantier_territoire_jalon } from "@prisma/client";
import { DerniereEvolution } from "@/shared/chantier/Chantier.interface";

type LigneJalon = Pick<
  chantier_territoire_jalon,
  | "tendance"
  | "taux_avancement"
  | "date_taux_avancement"
  | "taux_avancement_precedent"
  | "date_taux_avancement_precedent"
>;

// La dernière évolution est celle du jalon par défaut, quel que soit le jalon affiché.
export function versDerniereEvolution(
  ligne: LigneJalon | undefined,
  jalonParDefaut: number,
): DerniereEvolution {
  return {
    jalon: jalonParDefaut,
    tendance: ligne?.tendance ?? null,
    tauxAvancement: ligne?.taux_avancement ?? null,
    dateTauxAvancement: ligne?.date_taux_avancement?.toISOString() ?? null,
    tauxAvancementPrecedent: ligne?.taux_avancement_precedent ?? null,
    dateTauxAvancementPrecedent:
      ligne?.date_taux_avancement_precedent?.toISOString() ?? null,
  };
}
