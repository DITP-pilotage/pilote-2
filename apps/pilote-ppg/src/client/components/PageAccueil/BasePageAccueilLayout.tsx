import { FunctionComponent, ReactNode, useMemo, useState } from "react";
import Head from "next/head";
import { useSession } from "next-auth/react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useProfilUtilisateurConnecte } from "@/client/hooks/useProfilUtilisateurConnecte";
import { BarreLatérale } from "@/components/_commons/BarreLatérale/BarreLatérale";
import BarreLatéraleEncart from "@/components/_commons/BarreLatérale/BarreLatéraleEncart/BarreLatéraleEncart";
import { Filtres } from "@/components/PageAccueil/Filtres/Filtres";
import { PanelMenuNavigation } from "@/components/_commons/PanelMenuNavigation/PanelMenuNavigation";
import { FiltresActifs } from "@/components/PageAccueil/FiltresActifs/FiltresActifs";
import { BoutonNavigationFicheTerritoriale } from "@/components/PageAccueil/BoutonNavigationFicheTerritoriale";
import { BoutonNavigationRapportDetaille } from "@/components/BoutonNavigationRapportDetaille";
import { BoutonExportDesDonnees } from "@/components/PageAccueil/BoutonExportDesDonnees";
import { useAssistantPageContext } from "@/components/_commons/ChatUI/AlbertConversationProvider";
import { construireAgentContextTerritoire } from "@/components/PageAccueil/agentContextTerritoire";
import {
  scenariosTerritoireCoordinateur,
  scenariosTerritoireDITP,
} from "@/components/PageAccueil/scenariosTerritoire";
import { ModaleVideoAccueil } from "@/components/PageAccueil/PageChantiers/ModaleVideoAccueil/ModaleVideoAccueil";
import { ModaleInscriptionInfolettre } from "@/components/PageAccueil/PageChantiers/ModaleInscriptionInfoLettre/ModaleInscriptionInfolettre";
import { ModaleRenseignerService } from "@/components/PageAccueil/PageChantiers/ModaleRenseignerService/ModaleRenseignerService";
import { SlideInFormations } from "@/components/PageAccueil/SlideInFormations/SlideInFormations";
import { Axe } from "@/shared/axe/Axe.interface";
import { Ministère } from "@/shared/ministere/Ministere.interface";
import { MailleInterne } from "@/shared/maille/Maille.interface";
import { ProfilEnum } from "@/shared/profil/ProfilEnum";
import { profilsRégionaux } from "@/server/gestion-utilisateur/domain/Utilisateur.interface";
import { profilsTerritoriaux } from "@/shared/utilisateur/Utilisateur.interface";
import { estAutoriséAConsulterLaFicheTerritoriale } from "@/client/utils/fiche-territoriale/fiche-territoriale";
import { clsxm } from "@/utils/clsxm";
import type { AlbertAccess } from "@/server/albert-access/domain/checkAlbertAccess";

const PROFIL_AUTORISE_A_VOIR_FILTRE_TERRITORIALISE = new Set([
  ProfilEnum.CABINET_MTFP,
  ProfilEnum.PM_ET_CABINET,
  ProfilEnum.PR,
  ProfilEnum.CABINET_MINISTERIEL,
  ProfilEnum.DIR_ADMIN_CENTRALE,
  ProfilEnum.DROM,
  ProfilEnum.SECRETARIAT_GENERAL,
  ProfilEnum.DIR_PROJET,
  ProfilEnum.EQUIPE_DIR_PROJET,
  ProfilEnum.DITP_ADMIN,
  ProfilEnum.DITP_PILOTAGE,
  ProfilEnum.PREFET_REGION,
  ProfilEnum.COORDINATEUR_REGION,
  ProfilEnum.SERVICES_DECONCENTRES_REGION,
  ProfilEnum.RESPONSABLE_REGION,
]);

const PROFIL_REGIONAUX_AUTORISE_A_VOIR_FILTRE_TERRITORIALISE = new Set(
  profilsRégionaux,
);

const PROFIL_INTERDIT_DE_VOIR_LE_SELECTEUR_DE_MAILLE = new Set([
  ProfilEnum.COORDINATEUR_DEPARTEMENT,
  ProfilEnum.RESPONSABLE_DEPARTEMENT,
]);

interface BasePageAccueilLayoutProps {
  axes: Axe[];
  ministères: Ministère[];
  territoireCode: string;
  mailleSelectionnee: MailleInterne;
  mailleQuery: MailleInterne;
  jalon: number;
  nombreTotalChantiersAvecAlertes: number;
  aDejaVuVideoAccueil: boolean;
  doitAfficherLaModaleInfolettre: boolean;
  accesAlbert: AlbertAccess;
  children: ReactNode;
}

export const BasePageAccueilLayout: FunctionComponent<
  BasePageAccueilLayoutProps
> = ({
  axes,
  ministères,
  territoireCode,
  mailleSelectionnee,
  mailleQuery,
  jalon,
  nombreTotalChantiersAvecAlertes,
  aDejaVuVideoAccueil,
  doitAfficherLaModaleInfolettre: doitAfficherLaModaleInfolettreInitial,
  accesAlbert,
  children,
}) => {
  const { data: session } = useSession();
  const profil = useProfilUtilisateurConnecte();
  const estDITPAdmin = session?.profil === ProfilEnum.DITP_ADMIN;
  const estProfilNational =
    !!session && !profilsTerritoriaux.includes(session.profil);

  const contexteAssistant = useMemo(
    () => ({
      agentContext: construireAgentContextTerritoire({ territoireCode, jalon }),
      scenarios:
        accesAlbert.scenarios === "coordinateur"
          ? scenariosTerritoireCoordinateur({
              territoireCode,
              estProfilNational,
            })
          : scenariosTerritoireDITP({
              territoireCode,
              jalon,
              estDITPAdmin,
              estProfilNational,
            }),
    }),
    [
      territoireCode,
      jalon,
      accesAlbert.scenarios,
      estDITPAdmin,
      estProfilNational,
    ],
  );
  useAssistantPageContext(contexteAssistant);

  const estProfilTerritorialise =
    PROFIL_AUTORISE_A_VOIR_FILTRE_TERRITORIALISE.has(session?.profil || "");
  const estProfilRegionalAutoriseAVoirLaTerritorialisation =
    PROFIL_REGIONAUX_AUTORISE_A_VOIR_FILTRE_TERRITORIALISE.has(
      session?.profil || "",
    );
  const estAutoriseAVoirLeSelecteurDeMaille =
    !PROFIL_INTERDIT_DE_VOIR_LE_SELECTEUR_DE_MAILLE.has(session?.profil || "");

  const doitAfficherModaleRenseignerService =
    profil.service == null || profil.fonction == null;

  const [estOuverteBarreLatérale, setEstOuverteBarreLatérale] = useState(false);
  const [isModaleInfolettreOpen, setIsModaleInfolettreOpen] = useState(
    doitAfficherLaModaleInfolettreInitial,
  );
  const [isModaleVideoAccueilOpen, setIsModaleVideoAccueilOpen] =
    useState(!aDejaVuVideoAccueil);
  const [isModaleRenseignerServiceOpen, setIsModaleRenseignerServiceOpen] =
    useState(doitAfficherModaleRenseignerService);

  const filtresStatut = useQueryState(
    "statut",
    parseAsStringLiteral([
      "BROUILLON",
      "PUBLIE",
      "BROUILLON_ET_PUBLIE",
      "ARCHIVE",
    ]),
  );
  const chantiersSontArchives = filtresStatut?.includes("ARCHIVE") ?? false;

  const pathname = "/accueil/chantier/[territoireCode]";

  return (
    <div>
      <Head>
        <title>PILOTE - Piloter l'action publique par les résultats</title>
      </Head>
      <div className="flex">
        <BarreLatérale
          collapsesWhenPageNarrow
          estOuvert={estOuverteBarreLatérale}
          setEstOuvert={setEstOuverteBarreLatérale}
        >
          <BarreLatéraleEncart>
            <h1
              className={clsxm(
                "text-h2 md:text-h2-md p-0 mb-6",
                chantiersSontArchives
                  ? "text-dsfr-mention-grey"
                  : "text-dsfr-blue-france-sun-113",
              )}
            >
              {`${nombreTotalChantiersAvecAlertes} ${nombreTotalChantiersAvecAlertes >= 2 ? "chantiers" : "chantier"}`}
            </h1>
            <div className="flex flex-col items-start gap-2">
              {estAutoriséAConsulterLaFicheTerritoriale(
                session?.profil || "",
              ) ? (
                <BoutonNavigationFicheTerritoriale
                  jalon={jalon}
                  territoireCode={territoireCode}
                />
              ) : null}
              <BoutonNavigationRapportDetaille
                territoireCode={territoireCode}
              />
              <BoutonExportDesDonnees territoireCode={territoireCode} />
            </div>
          </BarreLatéraleEncart>
          <section>
            <Filtres
              afficherToutLesFiltres
              axes={axes}
              estProfilRegionalAutoriseAVoirLaTerritorialisation={
                estProfilRegionalAutoriseAVoirLaTerritorialisation
              }
              estProfilTerritorialise={estProfilTerritorialise}
              ministères={ministères}
            />
          </section>
        </BarreLatérale>
        <main className="w-full min-w-0">
          <div className="flex flex-wrap sticky top-0 z-[1] w-full shadow-[0_6px_18px_theme(colors.dsfr-shadow)] bg-dsfr-blue-france-850 pt-4">
            <PanelMenuNavigation
              estAutoriseAVoirLeSelecteurDeMaille={
                estAutoriseAVoirLeSelecteurDeMaille
              }
              mailleQuery={mailleQuery}
              pathname={pathname}
              setEstOuverteBarreLatérale={setEstOuverteBarreLatérale}
              territoireCode={territoireCode}
            />
            <FiltresActifs
              axes={axes}
              mailleSelectionnee={mailleSelectionnee}
              ministères={ministères}
            />
          </div>
          <div className="max-w-none overflow-hidden py-4 md:px-4">
            {children}
          </div>
          <ModaleVideoAccueil
            onOpenChange={setIsModaleVideoAccueilOpen}
            open={isModaleVideoAccueilOpen}
          />
          <ModaleRenseignerService
            onOpenChange={setIsModaleRenseignerServiceOpen}
            open={!isModaleVideoAccueilOpen && isModaleRenseignerServiceOpen}
          />
          <ModaleInscriptionInfolettre
            onOpenChange={setIsModaleInfolettreOpen}
            open={
              !isModaleVideoAccueilOpen &&
              !isModaleRenseignerServiceOpen &&
              isModaleInfolettreOpen
            }
          />
          <SlideInFormations
            pastilleAssistantVisible={accesAlbert.peutUtiliser}
            peutAfficher={
              !isModaleVideoAccueilOpen &&
              !isModaleRenseignerServiceOpen &&
              !isModaleInfolettreOpen
            }
          />
        </main>
      </div>
    </div>
  );
};
