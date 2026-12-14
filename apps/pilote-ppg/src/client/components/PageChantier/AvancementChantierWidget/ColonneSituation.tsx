import { FunctionComponent } from "react";
import EcartTauxAvancementPPG from "@/components/PageChantier/AvancementChantier/EcartTauxAvancementPPG/EcartTauxAvancementPPG";
import { BadgeTendance } from "@/components/PageAccueil/PageChantiers/TableauChantiers/Tendance/BadgeTendance";
import { api } from "@/server/framework/trpc/api";
import { WIDGET_STALE_TIME } from "@/components/_commons/Widget/constants";
import { pageChantier } from "@/components/PageChantier/PageChantierServerSideContext";
import { useMesureWidget } from "@/components/_commons/Widget/TuileWidget/useMesureWidget";
import { clsxm } from "@/utils/clsxm";
import { PiloteDateFormatter } from "@/utils/PiloteDateFormatter";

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
  const { derniereEvolution } = situation;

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
      <div className="flex flex-col gap-3 justify-center items-center">
        <div className="flex flex-col items-center">
          <strong className="mb-0 text-center">Evolution temporelle</strong>
          <span>{derniereEvolution.jalon}</span>
        </div>
        {derniereEvolution.tendance === null ? (
          <p className="mb-0 font-bold text-primary">Non calculable</p>
        ) : (
          <BadgeTendance
            estArchive={estArchive}
            tendance={derniereEvolution.tendance}
          />
        )}
        <div className="text-sm text-center">
          <strong className="mr-1">tendance</strong>
          du taux d'avancement par rapport au taux précédemment mesuré
          {derniereEvolution.tauxAvancementPrecedent !== null &&
          derniereEvolution.dateTauxAvancementPrecedent !== null ? (
            <>
              {" "}
              (
              <strong className="text-primary">
                {derniereEvolution.tauxAvancementPrecedent.toFixed(0)}%
              </strong>
              {", "}
              <span>
                {PiloteDateFormatter.isoMonthFranceMetropolitaine(
                  derniereEvolution.dateTauxAvancementPrecedent,
                )}
              </span>
              )
            </>
          ) : (
            <span className="m-0 font-bold text-primary">(Non défini)</span>
          )}
        </div>
      </div>
    </div>
  );
};
