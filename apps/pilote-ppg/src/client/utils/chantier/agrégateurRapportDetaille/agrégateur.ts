import { objectEntries } from "@/client/utils/objects/objects";
import { calculerMoyenne } from "@/client/utils/statistiques/statistiques";
import départements from "@/client/constants/départements.json";
import régions from "@/client/constants/régions.json";
import { Maille } from "@/shared/maille/Maille.interface";
import { ChantierRapportDetailleContrat } from "@/server/chantiers/app/contrats/ChantierRapportDetailleContratV2";
import { AgrégatParTerritoire } from "./agrégateur.interface";

type AvancementRegroupementDonnéesBrutesMaille = {
  annuel: (number | null)[];
};

type AvancementRegroupementDonnéesBrutesTerritoire = {
  annuel: { avancement: number | null; date: string | null };
};

export class AgrégateurChantierRapportDetailleParTerritoire {
  private readonly agrégat: AgrégatParTerritoire;

  constructor(private chantier: ChantierRapportDetailleContrat) {
    this.chantier = chantier;
    this.agrégat = this._créerAgrégatInitial();
  }

  agréger() {
    this._répartirLesDonnéesBrutesPourChaqueTerritoire();
    this._calculerLesRépartitions("nationale");
    this._calculerLesRépartitions("departementale");
    this._calculerLesRépartitions("regionale");
    return this.agrégat;
  }

  private _répartirLesDonnéesBrutesPourChaqueTerritoire() {
    objectEntries(this.chantier.mailles["nationale"]).forEach(
      ([territoireCode, donnéesTerritoire]) => {
        this.agrégat["nationale"].territoires[
          territoireCode
        ].donnéesBrutes.avancements = {
          annuel: {
            avancement: donnéesTerritoire.avancement.annuel,
            date: donnéesTerritoire.dateTauxAvancementAnnuel,
          },
        };
      },
    );
    objectEntries(this.chantier.mailles["departementale"]).forEach(
      ([territoireCode, donnéesTerritoire]) => {
        this.agrégat["departementale"].territoires[
          territoireCode
        ].donnéesBrutes.avancements = {
          annuel: {
            avancement: donnéesTerritoire.avancement.annuel,
            date: donnéesTerritoire.dateTauxAvancementAnnuel,
          },
        };
      },
    );
    objectEntries(this.chantier.mailles["regionale"]).forEach(
      ([territoireCode, donnéesTerritoire]) => {
        this.agrégat["regionale"].territoires[
          territoireCode
        ].donnéesBrutes.avancements = {
          annuel: {
            avancement: donnéesTerritoire.avancement.annuel,
            date: donnéesTerritoire.dateTauxAvancementAnnuel,
          },
        };
      },
    );
  }

  private _calculerLesRépartitions(maille: Maille) {
    let avancementsPourCetteMaille: AvancementRegroupementDonnéesBrutesMaille =
      {
        annuel: [],
      };
    objectEntries(this.agrégat[maille].territoires).forEach(
      ([territoireCode, donnéesTerritoire]) => {
        let avancementsPourCeTerritoireCode: AvancementRegroupementDonnéesBrutesTerritoire =
          {
            annuel: { avancement: null, date: null },
          };
        avancementsPourCeTerritoireCode.annuel =
          donnéesTerritoire.donnéesBrutes.avancements.annuel;
        avancementsPourCetteMaille.annuel = [
          ...avancementsPourCetteMaille.annuel,
          avancementsPourCeTerritoireCode.annuel.avancement,
        ];

        this._calculerLaRépartitionDesAvancementsParTerritoire(
          maille,
          avancementsPourCeTerritoireCode,
          territoireCode,
        );
      },
    );

    this._calculerLaRépartitionDesAvancementsParMaille(
      maille,
      avancementsPourCetteMaille,
    );
  }

  private _calculerLaRépartitionDesAvancementsParTerritoire(
    maille: Maille,
    avancements: AvancementRegroupementDonnéesBrutesTerritoire,
    territoireCode: string,
  ) {
    this.agrégat[maille].territoires[
      territoireCode
    ].répartition.avancements.annuel = avancements.annuel;
  }

  private _calculerLaRépartitionDesAvancementsParMaille(
    maille: Maille,
    avancements: AvancementRegroupementDonnéesBrutesMaille,
  ) {
    this.agrégat[maille].répartition.avancements.annuel.moyenne =
      calculerMoyenne(avancements.annuel);
  }

  private _créerDonnéesInitialesPourUnTerritoire() {
    return {
      répartition: {
        avancements: {
          annuel: { avancement: null, date: null },
        },
      },
      donnéesBrutes: {
        avancements: {
          annuel: { avancement: null, date: null },
        },
      },
    };
  }

  private _créerDonnéesInitialesPourUneMaille(listeDeTerritoireCode: string[]) {
    return {
      répartition: {
        avancements: {
          annuel: {
            moyenne: null,
          },
        },
      },
      territoires: Object.fromEntries(
        listeDeTerritoireCode.map((territoireCode) => [
          territoireCode,
          this._créerDonnéesInitialesPourUnTerritoire(),
        ]),
      ),
    };
  }

  private _créerAgrégatInitial(): AgrégatParTerritoire {
    return {
      nationale: this._créerDonnéesInitialesPourUneMaille(["NAT-FR"]),
      departementale: this._créerDonnéesInitialesPourUneMaille(
        départements.map((département) => département.territoireCode),
      ),
      regionale: this._créerDonnéesInitialesPourUneMaille(
        régions.map((région) => région.territoireCode),
      ),
    };
  }
}
