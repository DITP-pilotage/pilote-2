import { nouveaute as NouveauteModel } from "@prisma/client";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { NouveauteRepository } from "@/server/parametrage-nouveautes/domain/ports/NouveauteRepository";
import { Nouveaute } from "@/server/parametrage-nouveautes/domain/Nouveaute";

import { PilotePrismaClient } from "@/server/framework/persistence/PrismaTransaction";

const convertirNouveauteEnNouveauteModel = (
  nouveaute: Nouveaute,
): NouveauteModel => {
  return {
    id: nouveaute.id,
    contenu: nouveaute.contenu,
    date_creation: nouveaute.dateCreation,
    version: nouveaute.version,
    version_albert: nouveaute.versionAlbert,
    date: nouveaute.date,
  };
};

const convertirNouveauteEnNouveaute = (
  nouveauteModel: NouveauteModel,
): Nouveaute => {
  return Nouveaute.creerNouveaute({
    id: nouveauteModel.id,
    contenu: nouveauteModel.contenu,
    dateCreation: nouveauteModel.date_creation,
    version: nouveauteModel.version,
    versionAlbert: nouveauteModel.version_albert,
    date: nouveauteModel.date,
  });
};

export class PrismaNouveauteRepository implements NouveauteRepository {
  private prisma: PilotePrismaClient;

  constructor({ prisma }: { prisma: PrismaPilote }) {
    this.prisma = prisma.getInstance();
  }

  async creerNouveaute(nouveaute: Nouveaute): Promise<void> {
    const nouveauteModel = convertirNouveauteEnNouveauteModel(nouveaute);
    await this.prisma.nouveaute.create({ data: nouveauteModel });
  }

  async listerNouveautes(): Promise<Nouveaute[]> {
    const nouveautes = await this.prisma.nouveaute.findMany();
    return nouveautes
      .sort((a, b) => {
        const [aMajor, aMinor, aPatch] = a.version.split(".");
        const [bMajor, bMinor, bPatch] = b.version.split(".");
        if (+aMajor !== +bMajor) {
          return +bMajor - +aMajor;
        }
        if (+aMinor !== +bMinor) {
          return +bMinor - +aMinor;
        }
        return +bPatch - +aPatch;
      })
      .map(convertirNouveauteEnNouveaute);
  }

  async modifier(nouveaute: Nouveaute): Promise<void> {
    const nouveauteModel = convertirNouveauteEnNouveauteModel(nouveaute);

    await this.prisma.nouveaute.update({
      where: { id: nouveaute.id },
      data: nouveauteModel,
    });
  }

  // La version Albert de la nouveauté la plus récente qui en a une. Même ordre
  // que listerNouveautes : numéro de version décroissant, comparé segment par
  // segment (1.0.10 passe avant 1.0.9).
  async recupererDerniereVersionAlbert(): Promise<string | null> {
    const lignes = await this.prisma.$queryRaw<{ version_albert: string }[]>`
      SELECT version_albert
      FROM public.nouveaute
      WHERE version_albert IS NOT NULL
      ORDER BY string_to_array(version, '.')::int[] DESC
      LIMIT 1
    `;
    return lignes[0]?.version_albert ?? null;
  }
}
