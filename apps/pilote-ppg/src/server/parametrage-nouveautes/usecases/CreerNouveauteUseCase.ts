import { NouveauteRepository } from "@/server/parametrage-nouveautes/domain/ports/NouveauteRepository";
import { Nouveaute } from "@/server/parametrage-nouveautes/domain/Nouveaute";
import type { Inject } from "@/server/parametrage-nouveautes/module";

export class CreerNouveauteUseCase {
  private nouveauteRepository: NouveauteRepository;

  constructor({ nouveauteRepository }: Inject<"nouveauteRepository">) {
    this.nouveauteRepository = nouveauteRepository;
  }

  async execute({
    id,
    contenu,
    version,
    date,
    versionAlbert,
  }: {
    id: string;
    contenu: string;
    version: string;
    date: string;
    versionAlbert: string | null;
  }) {
    const contenuSanitized = Nouveaute.sanitizeHtml(contenu);

    const verifiedVersion = Nouveaute.verifyVersion(version);
    const verifiedVersionAlbert = Nouveaute.verifyVersionAlbert(versionAlbert);

    const nouveaute = Nouveaute.creerNouveaute({
      id,
      contenu: contenuSanitized,
      version: verifiedVersion,
      date,
      versionAlbert: verifiedVersionAlbert,
    });

    return this.nouveauteRepository.creerNouveaute(nouveaute);
  }
}
