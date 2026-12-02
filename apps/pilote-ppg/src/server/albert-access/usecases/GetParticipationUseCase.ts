import { AlbertAccessRepository } from "@/server/albert-access/domain/ports/AlbertAccessRepository";
import type { Inject } from "@/server/albert-access/module";

export class GetParticipationUseCase {
  private albertAccessRepository: AlbertAccessRepository;

  constructor({ albertAccessRepository }: Inject<"albertAccessRepository">) {
    this.albertAccessRepository = albertAccessRepository;
  }

  async execute({
    utilisateurId,
  }: {
    utilisateurId: string;
  }): Promise<{ dateParticipation: Date | null }> {
    const dateParticipation =
      await this.albertAccessRepository.getDateParticipation(utilisateurId);
    return { dateParticipation };
  }
}
