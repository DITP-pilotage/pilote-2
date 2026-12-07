import {
  formaterDateHeureOuNonRenseignee,
  formaterNumériqueOuValeurNonRenseignee,
  NON_APPLICABLE,
  NON_RENSEIGNEE,
} from "@/server/framework/csv/valeurs";
import { ProfilCode } from "@/shared/utilisateur/Utilisateur.interface";
import { OptionsExport } from "@/server/chantiers/usecases/OptionsExport";
import { HistoriqueIndicateurPourExport } from "@/server/chantiers/domain/HistoriqueIndicateurPourExport";
import {
  masquerPourProfilDROMEtMailleNat,
  verifierOptionChantiersSignales,
  verifierOptionEstBarometreEtEstTerritorialise,
  verifierOptionMeteo,
  verifierOptionPerimetreIds,
  verifierOptionStatut,
} from "@/server/chantiers/domain/ChantierPourExport";
import { IndicateurRepository } from "@/server/chantiers/domain/ports/IndicateurRepository";
import type { Inject } from "@/server/chantiers/module";
import { verifierApplicabiliteMaille } from "@/server/chantiers/domain/IndicateurPourExport";

const presenterEnHistoriqueIndicateurExportContrat = (
  historiqueIndicateurPourExport: HistoriqueIndicateurPourExport,
): string[] => {
  return [
    historiqueIndicateurPourExport.maille === "NAT"
      ? "1 - NAT"
      : historiqueIndicateurPourExport.maille === "REG"
        ? "2 - REG"
        : historiqueIndicateurPourExport.maille === "DEPT"
          ? "3 - DEPT"
          : NON_RENSEIGNEE,
    historiqueIndicateurPourExport.régionNom || NON_APPLICABLE,
    historiqueIndicateurPourExport.départementNom || NON_APPLICABLE,
    historiqueIndicateurPourExport.départementNom &&
    historiqueIndicateurPourExport.codeInsee
      ? `${historiqueIndicateurPourExport.codeInsee === "2A" ? "20A" : historiqueIndicateurPourExport.codeInsee === "2B" ? "20B" : historiqueIndicateurPourExport.codeInsee?.padStart(2, "0")} - ${historiqueIndicateurPourExport.départementNom}`
      : NON_APPLICABLE,
    historiqueIndicateurPourExport.chantierNom || NON_RENSEIGNEE,
    historiqueIndicateurPourExport.chantierId || NON_RENSEIGNEE,
    historiqueIndicateurPourExport.nom || NON_APPLICABLE,
    historiqueIndicateurPourExport.id || NON_RENSEIGNEE,
    formaterNumériqueOuValeurNonRenseignee(
      historiqueIndicateurPourExport.valeurInitiale,
      historiqueIndicateurPourExport.estApplicable,
    ),
    formaterDateHeureOuNonRenseignee(
      historiqueIndicateurPourExport.dateValeurInitiale,
      historiqueIndicateurPourExport.estApplicable,
      "MM-YYYY",
    ),
    formaterNumériqueOuValeurNonRenseignee(
      historiqueIndicateurPourExport.valeurCibleAnnuelle,
      historiqueIndicateurPourExport.estApplicable,
    ),
    formaterDateHeureOuNonRenseignee(
      historiqueIndicateurPourExport.dateValeurCibleAnnuelle,
      historiqueIndicateurPourExport.estApplicable,
      "MM-YYYY",
    ),
    formaterNumériqueOuValeurNonRenseignee(
      historiqueIndicateurPourExport.valeurAvancement,
      historiqueIndicateurPourExport.estApplicable,
    ),
    formaterDateHeureOuNonRenseignee(
      historiqueIndicateurPourExport.dateValeurAvancement,
      historiqueIndicateurPourExport.estApplicable,
      "MM-YYYY",
    ),
  ];
};

export class ExportCsvDesHistoriquesIndicateursUseCase {
  public static readonly NOMS_COLONNES = (jalon: number): string[] => {
    return [
      "Maille",
      "Région",
      "Département",
      "Code INSEE - Nom du département",
      "Chantier",
      "Chantier Id",
      "Indicateur",
      "Indicateur Id",
      "Valeur initiale",
      "Date valeur initiale",
      `Valeur cible année ${jalon}`,
      `Date valeur cible année ${jalon}`,
      "Valeur avancement",
      "Date valeur avancement",
    ];
  };

  private indicateurRepository: IndicateurRepository;

  constructor({ indicateurRepository }: Inject<"indicateurRepository">) {
    this.indicateurRepository = indicateurRepository;
  }

  public async *run({
    chantierIds,
    territoireCodes,
    profil,
    indicateurChunkSize,
    optionsExport,
    jalon,
    jalonParDefaut,
  }: {
    chantierIds: string[];
    territoireCodes: string[];
    profil: ProfilCode;
    indicateurChunkSize: number;
    optionsExport: OptionsExport;
    jalon: number;
    jalonParDefaut: number;
  }): AsyncGenerator<string[][]> {
    for (let i = 0; i < chantierIds.length; i += indicateurChunkSize) {
      const partialChantierIds = chantierIds.slice(i, i + indicateurChunkSize);

      const input = partialChantierIds.map((id) =>
        this.indicateurRepository
          .récupérerHistoriquePourExports(
            id,
            territoireCodes,
            jalon,
            jalonParDefaut,
          )
          .then((listeIndicateurTerritoireExport) =>
            (listeIndicateurTerritoireExport || []).reduce(
              (acc, historiqueIndicateursPourExport) => {
                if (
                  historiqueIndicateursPourExport &&
                  !masquerPourProfilDROMEtMailleNat(
                    profil,
                    historiqueIndicateursPourExport.périmètreIds,
                    historiqueIndicateursPourExport.maille,
                  ) &&
                  verifierApplicabiliteMaille(
                    historiqueIndicateursPourExport.maillesApplicables,
                    historiqueIndicateursPourExport.maille,
                  ) &&
                  verifierOptionPerimetreIds(
                    optionsExport,
                    historiqueIndicateursPourExport.périmètreIds,
                  ) &&
                  verifierOptionEstBarometreEtEstTerritorialise(
                    optionsExport,
                    historiqueIndicateursPourExport.chantierEstBaromètre,
                  ) &&
                  verifierOptionStatut(
                    optionsExport,
                    historiqueIndicateursPourExport.chantierStatut,
                  ) &&
                  verifierOptionMeteo(
                    optionsExport,
                    historiqueIndicateursPourExport.météo,
                  ) &&
                  verifierOptionChantiersSignales(
                    optionsExport,
                    historiqueIndicateursPourExport.chantierEcart,
                    historiqueIndicateursPourExport.chantierTendance,
                    historiqueIndicateursPourExport.chantierAvancementJalonParDefaut,
                    historiqueIndicateursPourExport.chantierCibleAttendue,
                    historiqueIndicateursPourExport.chantierAUnTauxAvancementDepartemental,
                    historiqueIndicateursPourExport.météo ?? "NON_RENSEIGNEE",
                    historiqueIndicateursPourExport.chantierAUnePropositionValeurAvancement,
                  )
                ) {
                  acc.push(
                    presenterEnHistoriqueIndicateurExportContrat(
                      historiqueIndicateursPourExport,
                    ),
                  );
                }
                return acc;
              },
              [] as string[][],
            ),
          ),
      );

      yield await Promise.all(input).then((result) => result.flat());
    }
  }
}
