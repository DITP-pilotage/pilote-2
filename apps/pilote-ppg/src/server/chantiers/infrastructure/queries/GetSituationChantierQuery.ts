import { Inject } from "@/server/chantiers/module";
import { calculerMediane } from "@/client/utils/statistiques/statistiques";
import { DerniereEvolution } from "@/shared/chantier/Chantier.interface";
import { versDerniereEvolution } from "@/server/chantiers/domain/derniereEvolution";

export type SituationChantierViewModel = {
  ecart: number | null;
  mediane: number | null;
  derniereEvolution: DerniereEvolution;
};

export class GetSituationChantierQuery {
  constructor(private readonly deps: Inject<"prisma">) {}

  async execute(params: {
    chantierId: string;
    jalon: number;
    jalonParDefaut: number;
    territoireCode: string;
  }): Promise<SituationChantierViewModel> {
    const prisma = this.deps.prisma.getInstance();

    const chantierTerritoire =
      await prisma.chantier_territoire.findUniqueOrThrow({
        where: {
          id_territoire_code: {
            id: params.chantierId,
            territoire_code: params.territoireCode,
          },
        },
        select: {
          maille: true,
        },
      });

    const jalonRow = await prisma.chantier_territoire_jalon.findUnique({
      where: {
        id_territoire_code_jalon: {
          id: params.chantierId,
          territoire_code: params.territoireCode,
          jalon: params.jalon,
        },
      },
      select: { ecart: true },
    });

    const jalonParDefautRow = await prisma.chantier_territoire_jalon.findUnique(
      {
        where: {
          id_territoire_code_jalon: {
            id: params.chantierId,
            territoire_code: params.territoireCode,
            jalon: params.jalonParDefaut,
          },
        },
        select: {
          tendance: true,
          taux_avancement: true,
          date_taux_avancement: true,
          taux_avancement_precedent: true,
          date_taux_avancement_precedent: true,
        },
      },
    );

    const allJalonRows = await prisma.chantier_territoire_jalon.findMany({
      where: {
        id: params.chantierId,
        jalon: params.jalon,
        maille: chantierTerritoire.maille,
      },
      select: { taux_avancement: true },
    });

    const mediane = calculerMediane(
      allJalonRows.map((row) => row.taux_avancement),
    );

    return {
      ecart: jalonRow?.ecart ?? null,
      mediane,
      derniereEvolution: versDerniereEvolution(
        jalonParDefautRow ?? undefined,
        params.jalonParDefaut,
      ),
    };
  }
}
