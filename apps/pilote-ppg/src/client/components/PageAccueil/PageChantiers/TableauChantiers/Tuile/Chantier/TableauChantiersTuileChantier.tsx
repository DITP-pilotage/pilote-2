import { FunctionComponent } from "react";
import { EcartTuileChantier } from "@/components/_commons/TexteColoré/EcartTuileChantier";
import TableauRéformesAvancement from "@/components/PageAccueil/TableauRéformes/Avancement/TableauRéformesAvancement";
import TableauRéformesMétéo from "@/components/PageAccueil/TableauRéformes/Météo/TableauRéformesMétéo";
import TypologiesPictos from "@/components/PageAccueil/PageChantiers/TableauChantiers/TypologiesPictos/TypologiesPictos";
import { DonnéesTableauChantiers } from "@/components/PageAccueil/PageChantiers/TableauChantiers/TableauChantiers.interface";
import { IconeMinistere } from "@/client/utils/mapperIconeMinistereVersIcone";
import { clsxm } from "@/utils/clsxm";
import { BadgeTendance } from "@/components/PageAccueil/PageChantiers/TableauChantiers/Tendance/BadgeTendance";
import { valeursDerniereEvolution } from "@/components/_commons/DerniereEvolution/valeursDerniereEvolution";

const TableauChantiersTuileChantier: FunctionComponent<{
  chantier: DonnéesTableauChantiers;
  afficherIcône: boolean;
  chantiersSontArchives: boolean;
}> = ({ chantier, afficherIcône, chantiersSontArchives }) => {
  const { derniereEvolution } = chantier;
  const valeurs = valeursDerniereEvolution(derniereEvolution);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
        {afficherIcône ? (
          <IconeMinistere
            className="shrink-0 w-5 h-5 mt-0.5 text-dsfr-blue-france-sun-113"
            icone={chantier.porteur?.icône}
          />
        ) : null}
        <span className="grow">{chantier.nom ?? undefined}</span>
        <div className="shrink-0 [&_svg]:w-5 [&_svg]:h-5">
          <TypologiesPictos typologies={chantier.typologie} />
        </div>
      </div>
      <div
        className={clsxm(
          "grid grid-cols-[3rem_minmax(0,12rem)_2.75rem] gap-x-4 items-start whitespace-nowrap [&>:first-child_svg]:w-8 [&>:first-child_svg]:h-8",
          afficherIcône && "pl-7",
        )}
      >
        <TableauRéformesMétéo
          chantiersSontArchives={chantiersSontArchives}
          dateDeMàjDonnéesQualitatives={chantier.dateDeMàjDonnéesQualitatives}
          météo={chantier.météo}
          taille="sm"
        />
        <TableauRéformesAvancement
          avancement={chantier.avancement}
          dateDeMàjDonnéesQuantitatives={chantier.dateDeMàjDonnéesQuantitatives}
          estArchive={chantiersSontArchives}
        />
        <div className="flex h-8 items-center">
          <EcartTuileChantier
            chantiersSontArchives={chantiersSontArchives}
            ecart={chantier.écart}
          />
        </div>
      </div>
      <div
        className={clsxm(
          "flex flex-col gap-1.5 border-t border-dsfr-grey-925 pt-3",
          afficherIcône && "ml-7",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-dsfr-mention-grey">
            Dernière évolution
          </span>
          {derniereEvolution.tendance === null ? (
            <span className="text-sm text-dsfr-mention-grey">
              Non calculable
            </span>
          ) : (
            <BadgeTendance
              estArchive={chantiersSontArchives}
              tendance={derniereEvolution.tendance}
            />
          )}
        </div>
        {derniereEvolution.tendance !== null && valeurs !== null && (
          <p className="mb-0 text-sm">
            {valeurs.tauxPrecedent} en {valeurs.datePrecedente}{" "}
            <span aria-hidden="true">→</span>
            <span className="sr-only">puis</span> {valeurs.taux} en{" "}
            {valeurs.date} (taux {derniereEvolution.jalon})
          </p>
        )}
      </div>
    </div>
  );
};

export default TableauChantiersTuileChantier;
