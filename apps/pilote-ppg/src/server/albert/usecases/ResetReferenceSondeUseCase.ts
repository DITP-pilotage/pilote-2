import type { Inject } from "@/server/albert/module";

/**
 * Fait repartir la référence de la sonde de zéro : quand Albert devient plus
 * lent pour de bon, ou quand la question de la sonde change (PIL-2122). Les
 * mesures antérieures restent en base.
 */
export class ResetReferenceSondeUseCase {
  constructor(private readonly deps: Inject<"gestionContenuRepository">) {}

  async execute({ now = new Date() }: { now?: Date } = {}): Promise<void> {
    await this.deps.gestionContenuRepository.mettreAJourContenu(
      "NEXT_BD_SONDE_ALBERT_DEBUT_REFERENCE",
      now.toISOString(),
    );
  }
}
