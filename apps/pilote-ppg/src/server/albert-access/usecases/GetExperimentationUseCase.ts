import { AlbertAccessRepository } from "@/server/albert-access/domain/ports/AlbertAccessRepository";
import type { Inject } from "@/server/albert-access/module";
import type { RecupererDerniereVersionAlbertUseCase } from "@/server/parametrage-nouveautes/usecases/RecupererDerniereVersionAlbertUseCase";

export type Experimentation = {
  dateAcceptation: Date | null;
  version: string | null;
};

// Ce que l'assistant affiche de l'expérimentation : si l'utilisateur en a
// accepté les conditions, et la version publiée dans les nouveautés.
export class GetExperimentationUseCase {
  private albertAccessRepository: AlbertAccessRepository;
  private recupererDerniereVersionAlbertUseCase: RecupererDerniereVersionAlbertUseCase;

  constructor({
    albertAccessRepository,
    recupererDerniereVersionAlbertUseCase,
  }: Inject<
    "albertAccessRepository" | "recupererDerniereVersionAlbertUseCase"
  >) {
    this.albertAccessRepository = albertAccessRepository;
    this.recupererDerniereVersionAlbertUseCase =
      recupererDerniereVersionAlbertUseCase;
  }

  async execute({
    utilisateurId,
  }: {
    utilisateurId: string;
  }): Promise<Experimentation> {
    const [dateAcceptation, version] = await Promise.all([
      this.albertAccessRepository.getDateAcceptation(utilisateurId),
      this.recupererDerniereVersionAlbertUseCase.execute(),
    ]);
    return { dateAcceptation, version };
  }
}
