import { NouveauteRepository } from "@/server/parametrage-nouveautes/domain/ports/NouveauteRepository";
import type { Inject } from "@/server/parametrage-nouveautes/module";

export class RecupererDerniereVersionAlbertUseCase {
  private nouveauteRepository: NouveauteRepository;

  constructor({ nouveauteRepository }: Inject<"nouveauteRepository">) {
    this.nouveauteRepository = nouveauteRepository;
  }

  async execute(): Promise<string | null> {
    return this.nouveauteRepository.recupererDerniereVersionAlbert();
  }
}
