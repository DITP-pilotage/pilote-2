import { FunctionComponent } from "react";
import { BadgeTendance } from "@/components/PageAccueil/PageChantiers/TableauChantiers/Tendance/BadgeTendance";
import { ChantierTendance } from "@/shared/chantier/Chantier.interface";

export const CelluleDerniereEvolution: FunctionComponent<{
  tendance: ChantierTendance | null;
  estArchive: boolean;
}> = ({ tendance, estArchive }) => {
  if (tendance === null) {
    return (
      <span className="text-dsfr-mention-grey">
        <span aria-hidden="true">–</span>
        <span className="sr-only">Non calculable</span>
      </span>
    );
  }

  return <BadgeTendance estArchive={estArchive} tendance={tendance} />;
};
