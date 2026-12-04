import { FunctionComponent } from "react";
import { BadgeTendance } from "@/components/PageAccueil/PageChantiers/TableauChantiers/Tendance/BadgeTendance";
import { Tooltip } from "@/components/shared/Tooltip";
import { DerniereEvolution } from "@/shared/chantier/Chantier.interface";
import {
  noteDerniereEvolution,
  valeursDerniereEvolution,
} from "@/components/_commons/DerniereEvolution/valeursDerniereEvolution";

export const CelluleDerniereEvolution: FunctionComponent<{
  derniereEvolution: DerniereEvolution;
  estArchive: boolean;
}> = ({ derniereEvolution, estArchive }) => {
  if (derniereEvolution.tendance === null) {
    return (
      <span className="text-dsfr-mention-grey">
        <span aria-hidden="true">–</span>
        <span className="sr-only">Non calculable</span>
      </span>
    );
  }

  const valeurs = valeursDerniereEvolution(derniereEvolution);

  return (
    <Tooltip.Root>
      <Tooltip.Trigger className="mx-0 px-0">
        <BadgeTendance
          estArchive={estArchive}
          tendance={derniereEvolution.tendance}
        />
      </Tooltip.Trigger>
      <Tooltip.Content>
        {valeurs !== null && (
          <p className="mb-0">
            {valeurs.tauxPrecedent} ({valeurs.datePrecedente}){" "}
            <span aria-hidden="true">→</span>
            <span className="sr-only">puis</span> {valeurs.taux} ({valeurs.date}
            )
          </p>
        )}
        <p className="mb-0">{noteDerniereEvolution(derniereEvolution.jalon)}</p>
      </Tooltip.Content>
    </Tooltip.Root>
  );
};
