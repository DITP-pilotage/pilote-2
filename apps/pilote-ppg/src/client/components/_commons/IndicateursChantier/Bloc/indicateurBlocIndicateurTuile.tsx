import { useBlocIndicateurContext } from "@/components/PageChantier/useBlocIndicateurContext";
import { useTerritoireSelectionne } from "@/components/PageChantier/PageChantierServerSideContext";
import { TableauValeursIndicateur } from "./TableauValeursIndicateur";

const IndicateurBlocIndicateurTuile = () => {
  const { detailIndicateurDuTerritoire, jalon } = useBlocIndicateurContext();
  const detailTerritoireSelectionne = useTerritoireSelectionne();

  return (
    <TableauValeursIndicateur
      données={detailIndicateurDuTerritoire}
      jalon={jalon}
      territoireNom={detailTerritoireSelectionne.nom}
    />
  );
};

export default IndicateurBlocIndicateurTuile;
