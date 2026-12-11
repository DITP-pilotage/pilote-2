import { CodeVerificationConnexion } from "@/server/authentification/domain/codeVerificationConnexion";

export type DestinataireCodeVerification = {
  utilisateurId: string;
  email: string;
  prenom: string;
};

export interface CodeVerificationConnexionRepository {
  recupererDestinataire({
    email,
  }: {
    email: string;
  }): Promise<DestinataireCodeVerification | null>;
  creer({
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
  }): Promise<void>;
  recupererLeDernier({
    sessionId,
  }: {
    sessionId: string;
  }): Promise<CodeVerificationConnexion | null>;
  compterLesEnvois({ sessionId }: { sessionId: string }): Promise<number>;
  enregistrerUneTentative({ id }: { id: string }): Promise<void>;
  marquerValide({ id, date }: { id: string; date: Date }): Promise<void>;
  estSessionValidee({ sessionId }: { sessionId: string }): Promise<boolean>;
}
