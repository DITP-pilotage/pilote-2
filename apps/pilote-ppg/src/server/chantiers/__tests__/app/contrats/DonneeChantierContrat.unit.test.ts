import { presenterEnDonneeTerritoireChantierContrat } from "@/server/chantiers/app/contrats/DonneeChantierContrat";
import { DonneeChantier } from "@/server/chantiers/domain/DonneeChantier";

const donneeChantier = (maille: string): DonneeChantier => ({
  id: "CH-001",
  nom: "Chantier 1",
  maille,
  axe: "Axe 1",
  territoireCode: `${maille}-01`,
  ministèreNom: null,
  tauxDAvancementDépartemental: 10,
  tauxDAvancementRégional: 20,
  tauxDAvancementNational: 30,
  météo: "NON_RENSEIGNEE",
  directeursProjetIds: [],
  responsablesLocauxIds: [],
  statut: "PUBLIE",
  estBaromètre: false,
  estTerritorialisé: false,
  commActionsÀVenir: null,
  commActionsÀValoriser: null,
  commFreinsÀLever: null,
  commCommentairesSurLesDonnées: null,
  commAutresRésultats: null,
  commAutresRésultatsNonCorrélésAuxIndicateurs: null,
  decStratSuiviDesDécisions: null,
  objNotreAmbition: null,
  objDéjàFait: null,
  objÀFaire: null,
  synthèseDesRésultats: null,
});

describe("presenterEnDonneeTerritoireChantierContrat", () => {
  it.each([
    ["DEPT", 10],
    ["REG", 20],
    ["NAT", 30],
  ])(
    "en maille %s, le champ déprécié taux_avancement_annuel reprend le taux de la maille",
    (maille, tauxAttendu) => {
      // When
      const contrat = presenterEnDonneeTerritoireChantierContrat(
        donneeChantier(maille),
        new Map(),
      );

      // Then
      expect(contrat.taux_avancement_annuel).toEqual(tauxAttendu);
    },
  );
});
