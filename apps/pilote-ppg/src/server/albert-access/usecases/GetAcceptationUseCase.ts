import { AlbertAccessRepository } from "@/server/albert-access/domain/ports/AlbertAccessRepository";
import type { Inject } from "@/server/albert-access/module";

export class GetAcceptationUseCase {
  private albertAccessRepository: AlbertAccessRepository;

  constructor({ albertAccessRepository }: Inject<"albertAccessRepository">) {
    this.albertAccessRepository = albertAccessRepository;
  }

  async execute({
    utilisateurId,
  }: {
    utilisateurId: string;
  }): Promise<{ dateAcceptation: Date | null }> {
    const dateAcceptation =
      await this.albertAccessRepository.getDateAcceptation(utilisateurId);
    return { dateAcceptation };
  }
}
