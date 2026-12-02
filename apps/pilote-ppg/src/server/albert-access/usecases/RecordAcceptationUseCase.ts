import { AlbertAccessRepository } from "@/server/albert-access/domain/ports/AlbertAccessRepository";
import type { Inject } from "@/server/albert-access/module";

export class RecordAcceptationUseCase {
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
  }): Promise<{ dateAcceptation: Date }> {
    await this.albertAccessRepository.setDateAcceptation(utilisateurId, date);
    return { dateAcceptation: date };
  }
}
