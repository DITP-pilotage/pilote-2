import { NouveauteRepository } from "@/server/parametrage-nouveautes/domain/ports/NouveauteRepository";
import type { Inject } from "@/server/parametrage-nouveautes/module";

export class RecupererDerniereVersionAlbertUseCase {
  private nouveauteRepository: NouveauteRepository;

  constructor({ nouveauteRepository }: Inject<"nouveauteRepository">) {
    this.nouveauteRepository = nouveauteRepository;
  }

  // Les nouveautés arrivent de la plus récente à la plus ancienne : la première
  // version Albert renseignée est la version courante de l'assistant.
  async execute(): Promise<string | null> {
    const nouveautes = await this.nouveauteRepository.listerNouveautes();
    return (
      nouveautes.find((nouveaute) => nouveaute.versionAlbert !== null)
        ?.versionAlbert ?? null
    );
  }
}
