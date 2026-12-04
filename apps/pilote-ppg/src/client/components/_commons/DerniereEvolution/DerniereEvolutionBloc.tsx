import { FunctionComponent } from "react";
import { BadgeTendance } from "@/components/PageAccueil/PageChantiers/TableauChantiers/Tendance/BadgeTendance";
import { Icone } from "@/components/_commons/Icone";
import { ArrowRightLineIcon } from "@/components/_commons/Icones/ArrowRightLineIcon";
import { DerniereEvolution } from "@/shared/chantier/Chantier.interface";
import { clsxm } from "@/utils/clsxm";
import {
  noteDerniereEvolution,
  valeursDerniereEvolution,
} from "./valeursDerniereEvolution";

const PointDEvolution: FunctionComponent<{
  taux: string;
  date: string;
  estActuel?: boolean;
}> = ({ taux, date, estActuel }) => (
  <span className="flex flex-col">
    <span
      className={clsxm("text-2xl font-bold", {
        "text-primary": estActuel,
        "text-dsfr-mention-grey": !estActuel,
      })}
    >
      {taux}
    </span>
    <span className="text-xs text-dsfr-mention-grey">en {date}</span>
  </span>
);

export const DerniereEvolutionBloc: FunctionComponent<{
  derniereEvolution: DerniereEvolution;
  estArchive?: boolean;
  titreClassName?: string;
}> = ({ derniereEvolution, estArchive, titreClassName }) => {
  const { jalon, tendance } = derniereEvolution;
  const valeurs = valeursDerniereEvolution(derniereEvolution);

  return (
    <div className="flex flex-col gap-3 justify-center items-center text-center">
      <strong className={clsxm("mb-0", titreClassName)}>
        Dernière évolution
      </strong>
      {tendance === null ? (
        <div className="flex flex-col gap-1">
          <p className="mb-0 font-bold text-primary">Non calculable</p>
          <p className="mb-0 text-sm text-dsfr-mention-grey">
            Il faut deux taux d'avancement {jalon} à deux dates différentes pour
            la calculer.
          </p>
        </div>
      ) : (
        <>
          <BadgeTendance estArchive={estArchive} tendance={tendance} />
          {valeurs !== null && (
            <p className="mb-0 flex items-center gap-3">
              <PointDEvolution
                date={valeurs.datePrecedente}
                taux={valeurs.tauxPrecedent}
              />
              <span aria-hidden="true">
                <Icone
                  className="w-6 h-6 text-dsfr-mention-grey"
                  icone={ArrowRightLineIcon}
                />
              </span>
              <span className="sr-only">puis</span>
              <PointDEvolution
                estActuel
                date={valeurs.date}
                taux={valeurs.taux}
              />
            </p>
          )}
          <p className="mb-0 text-xs text-dsfr-mention-grey">
            {noteDerniereEvolution(jalon)}
          </p>
        </>
      )}
    </div>
  );
};
