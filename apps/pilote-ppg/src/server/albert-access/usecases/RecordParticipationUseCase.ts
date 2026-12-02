import { AlbertAccessRepository } from "@/server/albert-access/domain/ports/AlbertAccessRepository";
import type { Inject } from "@/server/albert-access/module";

export class RecordParticipationUseCase {
  private albertAccessRepository: AlbertAccessRepository;

  constructor({ albertAccessRepository }: Inject<"albertAccessRepository">) {
    this.albertAccessRepository = albertAccessRepository;
  }

  async execute({
    utilisateurId,
    date,
  }: {
    utilisateurId: string;
    date: Date;
  }): Promise<{ dateParticipation: Date }> {
    await this.albertAccessRepository.setDateParticipation(utilisateurId, date);
    return { dateParticipation: date };
  }
}
