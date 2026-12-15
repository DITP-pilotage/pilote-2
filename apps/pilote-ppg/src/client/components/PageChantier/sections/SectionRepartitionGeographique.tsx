import { pageChantier } from "@/components/PageChantier/PageChantierServerSideContext";
import { ComparaisonTerritoires } from "@/components/PageChantier/ComparaisonTerritoires/ComparaisonTerritoires";
import { BasePageChantierSection } from "./BasePageChantierSection";

export const SectionRepartitionGeographique = () => {
  const { chantier, mailleQuery, jalon, territoireCode } =
    pageChantier.useServerSidePropsContext();

  return (
    <BasePageChantierSection
      id="cartes"
      sectionClassName="print:break-inside-avoid"
      titre="Répartition géographique"
    >
      <ComparaisonTerritoires
        chantierId={chantier.id}
        jalon={jalon}
        maille={mailleQuery}
        territoireCode={territoireCode}
      />
    </BasePageChantierSection>
  );
};
