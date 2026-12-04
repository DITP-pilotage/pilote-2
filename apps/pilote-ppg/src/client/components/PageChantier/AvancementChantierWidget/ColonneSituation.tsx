import { FunctionComponent } from "react";
import EcartTauxAvancementPPG from "@/components/PageChantier/AvancementChantier/EcartTauxAvancementPPG/EcartTauxAvancementPPG";
import { api } from "@/server/framework/trpc/api";
import { WIDGET_STALE_TIME } from "@/components/_commons/Widget/constants";
import { pageChantier } from "@/components/PageChantier/PageChantierServerSideContext";
import { useMesureWidget } from "@/components/_commons/Widget/TuileWidget/useMesureWidget";
import { clsxm } from "@/utils/clsxm";
import { DerniereEvolutionBloc } from "@/components/_commons/DerniereEvolution/DerniereEvolutionBloc";

const getLabelMaille = (territoireCode: string): string => {
  if (territoireCode.startsWith("DEPT-")) return "départements";
  if (territoireCode.startsWith("REG-")) return "régions";
  return "territoires";
};

export const ColonneSituation: FunctionComponent = () => {
  const {
    chantierInformations,
    territoireCode,
    jalon,
    jalonParDefaut,
    chantier,
  } = pageChantier.useServerSidePropsContext();
  const widget = useMesureWidget();

  const chantierId = chantierInformations.id;
  const estArchive = chantier.statut === "ARCHIVE";
  const isNational = territoireCode === "NAT-FR";

  const [situation] = api.chantier.recupererSituationChantier.useSuspenseQuery(
    { chantierId, jalon, jalonParDefaut, territoireCode },
    { staleTime: WIDGET_STALE_TIME },
  );

  return (
    <div
      className={clsxm("grid gap-4", {
        "grid-cols-2 items-start": widget.largeur >= 400,
      })}
    >
      {!isNational && (
        <>
          <div className="flex flex-col gap-3 flex-wrap justify-center items-center">
            <div className="flex flex-col items-center">
              <strong className="mb-0 text-center">
                Situation par rapport aux autres{" "}
                {getLabelMaille(territoireCode)}
              </strong>
              <span>{jalon}</span>
            </div>
            <EcartTauxAvancementPPG
              ecart={situation.ecart}
              estArchive={estArchive}
            />
            {situation.mediane !== null && (
              <p className="text-sm text-center mb-0">
                <strong className="mr-1">écart</strong>
                du taux d'avancement par rapport à la médiane (
                <strong className="text-pilote-ecart-blue">
                  {situation.mediane.toFixed(0)}%
                </strong>
                )
              </p>
            )}
          </div>
        </>
      )}
      <DerniereEvolutionBloc
        derniereEvolution={situation.derniereEvolution}
        estArchive={estArchive}
      />
    </div>
  );
};
