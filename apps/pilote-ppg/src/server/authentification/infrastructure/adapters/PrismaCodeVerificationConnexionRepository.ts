import { CodeVerificationConnexion } from "@/server/authentification/domain/codeVerificationConnexion";
import {
  CodeVerificationConnexionRepository,
  DestinataireCodeVerification,
} from "@/server/authentification/domain/ports/CodeVerificationConnexionRepository";
import type { Inject } from "@/server/authentification/module";

export class PrismaCodeVerificationConnexionRepository implements CodeVerificationConnexionRepository {
  constructor(private readonly dependencies: Inject<"prisma">) {}

  private get prisma() {
    return this.dependencies.prisma.getInstance();
  }

  async recupererDestinataire({
    email,
  }: {
    email: string;
  }): Promise<DestinataireCodeVerification | null> {
    const utilisateur = await this.prisma.utilisateur.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, email: true, prenom: true },
    });
    return utilisateur
      ? {
          utilisateurId: utilisateur.id,
          email: utilisateur.email,
          prenom: utilisateur.prenom,
        }
      : null;
  }

  async creer({
    sessionId,
    utilisateurId,
    empreinte,
    dateEnvoi,
    dateExpiration,
  }: {
    sessionId: string;
    utilisateurId: string;
    empreinte: string;
    dateEnvoi: Date;
    dateExpiration: Date;
  }): Promise<void> {
    await this.prisma.code_verification_connexion.create({
      data: {
        session_id: sessionId,
        utilisateur_id: utilisateurId,
        empreinte,
        date_envoi: dateEnvoi,
        date_expiration: dateExpiration,
      },
    });
  }

  async recupererLeDernier({
    sessionId,
  }: {
    sessionId: string;
  }): Promise<CodeVerificationConnexion | null> {
    const code = await this.prisma.code_verification_connexion.findFirst({
      where: { session_id: sessionId },
      orderBy: { date_envoi: "desc" },
    });
    return code
      ? {
          id: code.id,
          empreinte: code.empreinte,
          dateEnvoi: code.date_envoi,
          dateExpiration: code.date_expiration,
          nombreTentatives: code.nombre_tentatives,
          dateValidation: code.date_validation,
        }
      : null;
  }

  async compterLesEnvois({
    sessionId,
  }: {
    sessionId: string;
  }): Promise<number> {
    return this.prisma.code_verification_connexion.count({
      where: { session_id: sessionId },
    });
  }

  async enregistrerUneTentative({ id }: { id: string }): Promise<void> {
    await this.prisma.code_verification_connexion.update({
      where: { id },
      data: { nombre_tentatives: { increment: 1 } },
    });
  }

  async marquerValide({ id, date }: { id: string; date: Date }): Promise<void> {
    await this.prisma.code_verification_connexion.update({
      where: { id },
      data: { date_validation: date },
    });
  }

  async estSessionValidee({
    sessionId,
  }: {
    sessionId: string;
  }): Promise<boolean> {
    const nombre = await this.prisma.code_verification_connexion.count({
      where: { session_id: sessionId, date_validation: { not: null } },
    });
    return nombre > 0;
  }
}
