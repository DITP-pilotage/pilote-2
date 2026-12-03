import type { $Enums } from "@prisma/client";
import type { Inject } from "@/server/chantiers/module";
import { toISODate } from "@/server/app/domain/Dates";
import {
  NON_A_JOUR_WHERE,
  derniereValeurSelect,
  indicateursPubliesWhere,
} from "./indicateurNonAJour";

export type LigneIndicateurNonAJour = {
  chantierId: string;
  chantierNom: string;
  indicateurId: string;
  indicateurNom: string;
  periodicite: string | null;
  delaiDisponibiliteMois: number | null;
  maille: $Enums.Maille;
  territoireCode: string;
  territoireNom: string | null;
  /** Le libellé des écrans PILOTE (« 29 - Finistère »). */
  territoireNomAffiche: string;
  dateDerniereValeur: string | null;
  miseAJourAttendueDepuis: string | null;
};

export class GetIndicateursNonAJourQuery {
  constructor(private readonly deps: Inject<"prisma">) {}

  async execute(params: {
    chantierIds: string[];
    territoireCodes: string[];
    indicateurIds?: string[];
  }): Promise<LigneIndicateurNonAJour[]> {
    const lignes = await this.deps.prisma
      .getInstance()
      .indicateur_territoire.findMany({
        where: { AND: [indicateursPubliesWhere(params), NON_A_JOUR_WHERE] },
        orderBy: [
          { chantier_id: "asc" },
          { id: "asc" },
          { territoire_code: "asc" },
        ],
        select: {
          id: true,
          maille: true,
          territoire_code: true,
          territoire_nom: true,
          territoire: { select: { nom_affiche: true } },
          indicateur_territoire_jalon: derniereValeurSelect,
          prochaine_date_maj: true,
          indicateur_identite: {
            select: {
              nom: true,
              periodicite: true,
              delai_disponibilite: true,
              chantier_identite: { select: { id: true, nom: true } },
            },
          },
        },
      });

    return lignes.map((ligne) => {
      const dateDerniereValeur =
        ligne.indicateur_territoire_jalon.at(0)?.date_valeur_actuelle;
      return {
        chantierId: ligne.indicateur_identite.chantier_identite.id,
        chantierNom: ligne.indicateur_identite.chantier_identite.nom,
        indicateurId: ligne.id,
        indicateurNom: ligne.indicateur_identite.nom,
        periodicite: ligne.indicateur_identite.periodicite,
        delaiDisponibiliteMois: ligne.indicateur_identite.delai_disponibilite,
        maille: ligne.maille,
        territoireCode: ligne.territoire_code,
        territoireNom: ligne.territoire_nom,
        territoireNomAffiche: ligne.territoire.nom_affiche,
        dateDerniereValeur: dateDerniereValeur
          ? toISODate(dateDerniereValeur)
          : null,
        miseAJourAttendueDepuis: ligne.prochaine_date_maj
          ? toISODate(ligne.prochaine_date_maj)
          : null,
      };
    });
  }
}
