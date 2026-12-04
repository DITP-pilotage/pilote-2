import INFOBULLE_CONTENUS from "@/client/constants/infobulles";
import {
  pageChantier,
  useTerritoireSelectionne,
} from "@/components/PageChantier/PageChantierServerSideContext";
import { AvancementChantierWidget } from "@/components/PageChantier/AvancementChantierWidget/AvancementChantierWidget";
import { explicationDerniereEvolution } from "@/components/_commons/DerniereEvolution/explicationDerniereEvolution";
import { BasePageChantierSection } from "./BasePageChantierSection";

const useExplicationPonderation = () => {
  const { indicateurPondérations } = pageChantier.useServerSidePropsContext();
  const territoireSélectionné = useTerritoireSelectionne();
  if (indicateurPondérations.length === 0) {
    return INFOBULLE_CONTENUS.chantier.avancement.aucunIndicateur(
      territoireSélectionné.maille,
    );
  }

  if (indicateurPondérations.length === 1) {
    return INFOBULLE_CONTENUS.chantier.avancement.unSeulIndicateur(
      territoireSélectionné.maille,
      indicateurPondérations[0],
    );
  }

  return INFOBULLE_CONTENUS.chantier.avancement.plusieursIndicateurs(
    territoireSélectionné.maille,
    indicateurPondérations,
  );
};

const useInfobulle = () => {
  const { jalonParDefaut } = pageChantier.useServerSidePropsContext();
  const explicationPonderation = useExplicationPonderation();

  return (
    <>
      {explicationPonderation}
      <div className="mt-4">{explicationDerniereEvolution(jalonParDefaut)}</div>
    </>
  );
};

export const SectionAvancementChantier = () => {
  const infobulle = useInfobulle();

  return (
    <BasePageChantierSection
      id="avancement"
      infobulle={infobulle}
      sectionClassName="print:break-inside-avoid [grid-area:avancement]"
      titre="Avancement du chantier"
    >
      <AvancementChantierWidget />
    </BasePageChantierSection>
  );
};
