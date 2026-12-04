import { $Enums, type Prisma } from "@prisma/client";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { SEUIL_ECART_MEDIANE } from "@/shared/chantier/avancement/ecartMediane";

type ChantierIdentite = {
  id: string;
  nom: string;
  axe: string;
  ppg: string;
  ministeres: string[];
  mailles_applicables: string[];
  directeurs_projet_ids: string[];
};

type SyntheseResultat = {
  meteo: string | null;
  commentaire: string | null;
  date_meteo: string | null;
  date_commentaire: string | null;
  auteur_creation_id: string;
  auteur_modification_id: string;
};

type CommentaireResult = {
  contenu: string;
  date: string;
};

export type ChantierResult = {
  chantier: ChantierIdentite;
  responsables_locaux_ids: string[];
  coordinateurs_territoriaux_ids: string[];
  meteo: string | null;
  tendance: string | null;
  ecart: number | null;
  taux_avancement: number | null;
  est_en_retard: boolean;
  est_en_difficulte: boolean;
  synthese: SyntheseResultat | null;
  commentaires: {
    donnees: CommentaireResult | null;
    autresResultats: CommentaireResult | null;
  };
};

export type GetChantiersResult = {
  territoire_code: string;
  territoire_nom: string;
  jalon: number;
  chantiers: ChantierResult[];
};

export type GetChantiersParams = {
  territoireCodes: string[];
  jalon: number;
  /** La tendance se lit toujours sur ce jalon, quel que soit `jalon`. */
  jalonParDefaut: number;
  chantierIds?: string[];
  view?: "all" | "en_retard" | "en_difficulte";
  tendance?: "HAUSSE" | "BAISSE" | "STAGNATION";
  meteo?: "SOLEIL" | "COUVERT" | "NUAGE" | "ORAGE";
};

export class GetChantiersQuery {
  constructor(private readonly deps: { prisma: PrismaPilote }) {}

  /** Un résultat par territoire, dans l'ordre des codes demandés. */
  async execute(params: GetChantiersParams): Promise<GetChantiersResult[]> {
    const prisma = this.deps.prisma.getInstance();

    const territoireCodes = [...new Set(params.territoireCodes)];
    const territoires = await prisma.territoire.findMany({
      where: { code: { in: territoireCodes } },
    });
    const territoiresInconnus = territoireCodes.filter(
      (code) => !territoires.some((territoire) => territoire.code === code),
    );
    if (territoiresInconnus.length > 0) {
      throw new Error(
        `Territoires inconnus : ${territoiresInconnus.join(", ")}`,
      );
    }

    const where = this.buildWhere(params);
    const view = params.view;

    const chantiersTerritoire = await prisma.chantier_territoire.findMany({
      where,
      include: {
        chantier_identite: true,
        chantier_territoire_jalon: {
          where: { jalon: { in: [params.jalon, params.jalonParDefaut] } },
        },
        syntheses_des_resultats: {
          where: { statut: $Enums.statut_publication.PUBLIE },
          orderBy: { date_modification: "desc" },
          take: 1,
        },
        commentaires: {
          where: {
            statut: "PUBLIE",
            type: {
              in: ["commentaires_sur_les_donnees", "autres_resultats_obtenus"],
            },
          },
          orderBy: { date_modification: "desc" },
        },
      },
    });

    const chantiers = chantiersTerritoire.map((ct) => {
      const jalon = ct.chantier_territoire_jalon.find(
        (chantierJalon) => chantierJalon.jalon === params.jalon,
      );
      const jalonParDefaut = ct.chantier_territoire_jalon.find(
        (chantierJalon) => chantierJalon.jalon === params.jalonParDefaut,
      );
      const ecart = jalon?.ecart ?? null;
      const meteo = ct.meteo;
      const estEnRetard = ecart !== null && ecart <= -SEUIL_ECART_MEDIANE;
      const estEnDifficulte = meteo === "ORAGE" || meteo === "NUAGE";

      const commentaireDonnees = ct.commentaires.find(
        (c) => c.type === "commentaires_sur_les_donnees",
      );
      const commentaireAutresResultats = ct.commentaires.find(
        (c) => c.type === "autres_resultats_obtenus",
      );

      return {
        territoireCode: ct.territoire_code,
        resultat: {
          chantier: {
            id: ct.chantier_identite.id,
            nom: ct.chantier_identite.nom,
            axe: ct.chantier_identite.axe,
            ppg: ct.chantier_identite.ppg,
            ministeres: ct.chantier_identite.ministeres_acronymes,
            mailles_applicables: ct.chantier_identite.mailles_applicables,
            directeurs_projet_ids: ct.chantier_identite.directeurs_projet_ids,
          },
          responsables_locaux_ids: ct.responsables_locaux_ids,
          coordinateurs_territoriaux_ids: ct.coordinateurs_territoriaux_ids,
          meteo: ct.meteo,
          tendance: jalonParDefaut?.tendance ?? null,
          ecart,
          taux_avancement: jalon?.taux_avancement ?? null,
          est_en_retard: estEnRetard,
          est_en_difficulte: estEnDifficulte,
          synthese:
            ct.syntheses_des_resultats.length > 0
              ? {
                  meteo: ct.syntheses_des_resultats[0].meteo,
                  commentaire: ct.syntheses_des_resultats[0].commentaire,
                  date_meteo:
                    ct.syntheses_des_resultats[0].date_modification?.toISOString() ??
                    null,
                  date_commentaire:
                    ct.syntheses_des_resultats[0].date_modification?.toISOString() ??
                    null,
                  auteur_creation_id:
                    ct.syntheses_des_resultats[0].auteur_creation_id,
                  auteur_modification_id:
                    ct.syntheses_des_resultats[0].auteur_modification_id,
                }
              : null,
          commentaires: {
            donnees: commentaireDonnees
              ? {
                  contenu: commentaireDonnees.contenu,
                  date: commentaireDonnees.date_modification.toISOString(),
                }
              : null,
            autresResultats: commentaireAutresResultats
              ? {
                  contenu: commentaireAutresResultats.contenu,
                  date: commentaireAutresResultats.date_modification.toISOString(),
                }
              : null,
          },
        } satisfies ChantierResult,
      };
    });

    return territoireCodes.map((territoireCode) => ({
      territoire_code: territoireCode,
      territoire_nom:
        territoires.find((territoire) => territoire.code === territoireCode)
          ?.nom ?? territoireCode,
      jalon: params.jalon,
      chantiers: this.sort(
        chantiers
          .filter((chantier) => chantier.territoireCode === territoireCode)
          .map(({ resultat }) => resultat),
        view,
      ),
    }));
  }

  private buildWhere(
    params: GetChantiersParams,
  ): Prisma.chantier_territoireWhereInput {
    const base: Prisma.chantier_territoireWhereInput = {
      territoire_code: { in: params.territoireCodes },
      est_applicable: true,
      chantier_identite: { statut: "PUBLIE" },
    };

    const filters: Prisma.chantier_territoireWhereInput[] = [];

    if (params.chantierIds && params.chantierIds.length > 0) {
      filters.push({ id: { in: params.chantierIds } });
    }

    if (params.view === "en_retard") {
      filters.push({
        chantier_territoire_jalon: {
          some: { jalon: params.jalon, ecart: { lte: -SEUIL_ECART_MEDIANE } },
        },
      });
    }

    if (params.view === "en_difficulte") {
      filters.push({ meteo: { in: ["ORAGE", "NUAGE"] } });
    }

    if (params.tendance) {
      filters.push({
        chantier_territoire_jalon: {
          some: { jalon: params.jalonParDefaut, tendance: params.tendance },
        },
      });
    }

    if (params.meteo) {
      filters.push({ meteo: params.meteo });
    }

    if (filters.length === 0) {
      return base;
    }

    return { ...base, AND: filters };
  }

  private sort(
    chantiers: ChantierResult[],
    view?: "all" | "en_retard" | "en_difficulte",
  ): ChantierResult[] {
    return [...chantiers].sort((a, b) => {
      if (view === "en_retard") {
        return (a.ecart ?? 0) - (b.ecart ?? 0);
      }

      if (view === "en_difficulte") {
        if (a.meteo === "ORAGE" && b.meteo !== "ORAGE") return -1;
        if (a.meteo !== "ORAGE" && b.meteo === "ORAGE") return 1;
        return 0;
      }

      return a.chantier.id.localeCompare(b.chantier.id);
    });
  }
}
