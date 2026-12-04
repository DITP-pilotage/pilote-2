import { DerniereEvolution } from "@/shared/chantier/Chantier.interface";
import { PiloteDateFormatter } from "@/utils/PiloteDateFormatter";

export type ValeursDerniereEvolution = {
  tauxPrecedent: string;
  datePrecedente: string;
  taux: string;
  date: string;
};

/** Les deux taux et leurs dates, formatés ; null s'il en manque un (taux masqués compris). */
export const valeursDerniereEvolution = ({
  tauxAvancementPrecedent,
  dateTauxAvancementPrecedent,
  tauxAvancement,
  dateTauxAvancement,
}: DerniereEvolution): ValeursDerniereEvolution | null => {
  if (
    tauxAvancementPrecedent === null ||
    dateTauxAvancementPrecedent === null ||
    tauxAvancement === null ||
    dateTauxAvancement === null
  ) {
    return null;
  }

  return {
    tauxPrecedent: `${tauxAvancementPrecedent.toFixed(0)}%`,
    datePrecedente: PiloteDateFormatter.isoMonthFranceMetropolitaine(
      dateTauxAvancementPrecedent,
    ),
    taux: `${tauxAvancement.toFixed(0)}%`,
    date: PiloteDateFormatter.isoMonthFranceMetropolitaine(dateTauxAvancement),
  };
};

export const noteDerniereEvolution = (jalon: number) =>
  `Calculée sur les taux d'avancement ${jalon} des indicateurs.`;
