import { Chantier } from "@/shared/chantier/Chantier.interface";
import { resolveResponsables } from "@/server/chantiers/app/contrats/resolveResponsables";
import {
  Territoire,
  TerritoiresDonnées,
} from "@/shared/territoire/Territoire.interface";
import { Ministère } from "@/shared/ministere/Ministere.interface";
import {
  EntreePrismaChantier,
  PrismaChantier,
} from "@/server/chantiers/domain/PrismaChantier";
import { verifyValeurIsNotNullOrUndefined } from "@/server/utils/VerifyValeurIsNotNullOrUndefined";
import { Meteo } from "@/shared/meteo/Meteo.interface";
import { NOMS_MAILLES } from "@/shared/maille/mailleSQLParser";
import { UtilisateurEnrichi } from "@/server/chantiers/domain/ports/UtilisateurRepository";

export type ChantierContrat = Chantier;

class ErreurChantierSansMailleNationale extends Error {
  constructor(idChantier: string) {
    super(`Erreur: le chantier '${idChantier}' n'a pas de maille nationale.`);
  }
}

export function créerDonnéesTerritoires(
  territoires: Territoire[],
  chantierRows: EntreePrismaChantier[],
  utilisateurParId: Map<string, UtilisateurEnrichi>,
  jalon: number,
  jalonParDefaut: number,
) {
  let donnéesTerritoires: TerritoiresDonnées = {};

  territoires.forEach((t) => {
    const chantierRow = chantierRows.find((c) => c.territoire_code === t.code);
    const chantierJalon = chantierRow?.chantier_territoire_jalon.find(
      (chantierTerritoireJalon) => chantierTerritoireJalon.jalon === jalon,
    );
    const chantierJalonParDefaut = chantierRow?.chantier_territoire_jalon.find(
      (chantierTerritoireJalon) =>
        chantierTerritoireJalon.jalon === jalonParDefaut,
    );

    donnéesTerritoires[t.code] = {
      territoireCode: t.code,
      codeInsee: t.codeInsee,
      avancement: {
        annuel: verifyValeurIsNotNullOrUndefined(
          chantierJalon?.taux_avancement,
        ),
      },
      estApplicable: chantierRow?.est_applicable ?? null,
      météo: (chantierRow?.meteo as Meteo) ?? "NON_RENSEIGNEE",
      écart: chantierJalon?.ecart ?? null,
      tendance: chantierJalonParDefaut?.tendance ?? null,
      dateDeMàjDonnéesQualitatives:
        chantierRow?.derniere_maj_date_qualitative?.toISOString() || null,
      dateTauxAvancementAnnuel:
        chantierJalon?.date_taux_avancement?.toISOString() ?? null,
      responsableLocal: [],
      coordinateurTerritorial: [],
      mailleSourceDonnees: chantierRow?.donnees_maille_source
        ? NOMS_MAILLES[chantierRow.donnees_maille_source]
        : null,
      nombrePropositionValeur:
        chantierRow?.nombre_propositions_valeur_actuelle ?? 0,
      nombrePropositionValeurPonderee:
        chantierRow?.nombre_propositions_valeur_actuelle_ponderee ?? 0,
    };

    if (!!chantierRow) {
      donnéesTerritoires[t.code].responsableLocal.push(
        ...resolveResponsables(
          chantierRow.responsables_locaux_ids || [],
          utilisateurParId,
        ),
      );
      donnéesTerritoires[t.code].coordinateurTerritorial.push(
        ...resolveResponsables(
          chantierRow.coordinateurs_territoriaux_ids || [],
          utilisateurParId,
        ),
      );
    }
  });

  return donnéesTerritoires;
}

export const presenterEnChantierContrat = (
  chantierIdentite: PrismaChantier,
  territoires: Territoire[],
  ministères: Ministère[],
  utilisateurParId: Map<string, UtilisateurEnrichi>,
  jalon: number,
  jalonParDefaut: number,
): Chantier => {
  const chantierMailleNationale = chantierIdentite.chantier_territoire.find(
    (c) => c.maille === "NAT",
  );
  const listeChantiersMailleDépartementale =
    chantierIdentite.chantier_territoire.filter((c) => c.maille === "DEPT");
  const listeChantiersMailleRégionale =
    chantierIdentite.chantier_territoire.filter((c) => c.maille === "REG");

  if (!chantierMailleNationale) {
    throw new ErreurChantierSansMailleNationale(chantierIdentite.id);
  }

  const chantierMailleNationaleJalon =
    chantierMailleNationale.chantier_territoire_jalon.find(
      (chantierTerritoireJalon) => chantierTerritoireJalon.jalon === jalon,
    );
  const chantierMailleNationaleJalonParDefaut =
    chantierMailleNationale.chantier_territoire_jalon.find(
      (chantierTerritoireJalon) =>
        chantierTerritoireJalon.jalon === jalonParDefaut,
    );

  const result: Chantier = {
    id: chantierIdentite.id,
    nom: chantierIdentite.nom,
    axe: chantierIdentite.axe,
    ppg: chantierIdentite.ppg,
    périmètreIds: chantierIdentite.perimetre_ids,
    ate: chantierIdentite.ate,
    statut: chantierIdentite.statut,
    cibleAttendu: chantierIdentite.cible_attendue,
    maillesApplicables: chantierIdentite.mailles_applicables.map(
      (maille) => NOMS_MAILLES[maille],
    ),
    mailles: {
      nationale: {
        "NAT-FR": {
          territoireCode: chantierMailleNationale.territoire_code,
          codeInsee: chantierMailleNationale.code_insee,
          avancement: {
            annuel: verifyValeurIsNotNullOrUndefined(
              chantierMailleNationaleJalon?.taux_avancement,
            ),
          },
          météo: (chantierMailleNationale?.meteo as Meteo) ?? "NON_RENSEIGNEE",
          écart: null,
          tendance: chantierMailleNationaleJalonParDefaut?.tendance ?? null,
          dateDeMàjDonnéesQualitatives:
            chantierMailleNationale.derniere_maj_date_qualitative?.toISOString() ??
            null,
          dateTauxAvancementAnnuel:
            chantierMailleNationaleJalon?.date_taux_avancement?.toISOString() ??
            null,
          estApplicable: chantierMailleNationale.est_applicable,
          responsableLocal: [],
          coordinateurTerritorial: [],
          mailleSourceDonnees: null,
          nombrePropositionValeurPonderee: 0,
          nombrePropositionValeur: [
            ...listeChantiersMailleDépartementale,
            ...listeChantiersMailleRégionale,
          ].some((chantier) => chantier.nombre_propositions_valeur_actuelle > 0)
            ? 1
            : 0,
        },
      },
      departementale: créerDonnéesTerritoires(
        territoires.filter((t) => t.maille === "departementale"),
        listeChantiersMailleDépartementale,
        utilisateurParId,
        jalon,
        jalonParDefaut,
      ),
      regionale: créerDonnéesTerritoires(
        territoires.filter((t) => t.maille === "regionale"),
        listeChantiersMailleRégionale,
        utilisateurParId,
        jalon,
        jalonParDefaut,
      ),
    },
    responsables: {
      porteur:
        ministères.find((m) => m.id === chantierIdentite.ministeres[0]) ?? null,
      coporteurs: chantierIdentite.ministeres
        .slice(1)
        .map(
          (coporteurId) => ministères.find((m) => m.id === coporteurId) ?? null,
        )
        .filter((coporteur): coporteur is Ministère => coporteur !== null),
      directeursAdminCentrale: [],
      directeursProjet: [],
    },
    estBaromètre: !!chantierIdentite.est_barometre,
    estTerritorialisé: !!chantierIdentite.est_territorialise,
    tauxAvancementDonnéeTerritorialisée: {
      departementale: !!chantierIdentite.possede_taux_avancement_departemental,
      regionale: !!chantierIdentite.possede_taux_avancement_regional,
    },
    météoDonnéeTerritorialisée: {
      departementale: !!chantierIdentite.possede_meteo_departemental,
      regionale: !!chantierIdentite.possede_meteo_regional,
    },
    territoiresApplicables: chantierIdentite.chantier_territoire
      .filter((chantierTerritoire) => chantierTerritoire.est_applicable)
      .map((chantierTerritoire) => chantierTerritoire.territoire_code),
  };

  if (chantierIdentite.directeurs_administration_centrale) {
    const directeurs = chantierIdentite.directeurs_administration_centrale;
    const directions = chantierIdentite.directions_administration_centrale;
    for (const [i, directeur] of directeurs.entries()) {
      result.responsables.directeursAdminCentrale.push({
        nom: directeur,
        direction: directions[i],
      });
    }
  }

  result.responsables.directeursProjet.push(
    ...resolveResponsables(
      chantierIdentite.directeurs_projet_ids || [],
      utilisateurParId,
    ),
  );

  return result;
};
