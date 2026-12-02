import { FunctionComponent } from "react";
import { EditeurContenu3Colonnes } from "@/components/_commons/EditeurContenu3Colonnes/EditeurContenu3Colonnes";
import { useEditionNouveaute } from "./useEditionNouveaute";

const CHAMP =
  "w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary";

export const PagePanelAdministrateurNouveaute: FunctionComponent = () => {
  const {
    items,
    itemSelectionneId,
    selectionnerItem,
    creer,
    estChargement,
    contenu,
    setContenu,
    version,
    setVersion,
    versionAlbert,
    setVersionAlbert,
    versionAlbertPrecedente,
    passerALaVersionAlbertSuivante,
    date,
    setDate,
    sauvegarder,
  } = useEditionNouveaute();

  return (
    <EditeurContenu3Colonnes
      champsSupplementaires={
        <div className="flex flex-wrap items-start gap-3">
          <div className="w-20">
            <label
              className="block text-sm font-medium text-gray-700 mb-1"
              htmlFor="nouveaute-version"
            >
              Version
            </label>
            <input
              className={CHAMP}
              id="nouveaute-version"
              onChange={(event) => setVersion(event.target.value)}
              type="text"
              value={version}
            />
          </div>
          <div className="w-36">
            <label
              className="block text-sm font-medium text-gray-700 mb-1"
              htmlFor="nouveaute-date"
            >
              Date
            </label>
            <input
              className={CHAMP}
              id="nouveaute-date"
              onChange={(event) => setDate(event.target.value)}
              type="date"
              value={date}
            />
          </div>
          <div className="w-28">
            <label
              className="block text-sm font-medium text-gray-700 mb-1 whitespace-nowrap"
              htmlFor="nouveaute-version-albert"
            >
              Version Albert
            </label>
            <input
              className={CHAMP}
              id="nouveaute-version-albert"
              onChange={(event) => setVersionAlbert(event.target.value)}
              placeholder={versionAlbertPrecedente ?? "Facultatif"}
              type="text"
              value={versionAlbert}
            />
            <button
              className="mt-1 text-xs font-medium text-primary underline-offset-2 hover:underline"
              onClick={passerALaVersionAlbertSuivante}
              type="button"
            >
              Nouvelle version
            </button>
          </div>
        </div>
      }
      contenu={contenu}
      contenuPreview={contenu}
      estChargement={estChargement}
      itemSelectionneId={itemSelectionneId}
      items={items}
      libelleBoutonCreer="Nouvelle nouveauté"
      onContenuChange={setContenu}
      onCreer={creer}
      onSauvegarder={sauvegarder}
      onSelectionItem={selectionnerItem}
    />
  );
};
