import { $Enums } from "@prisma/client";
import { isRecent } from "@/server/albert/domain/sondeStatus";
import type { Inject } from "@/server/albert/module";

/**
 * Faut-il afficher le bandeau dans l'assistant ? Jamais si la sonde s'est
 * arrêtée : une vieille mesure ne dit rien de l'état présent (PIL-2122).
 */
export class IsAlbertPerturbeQuery {
  constructor(
    private readonly deps: Inject<
      "mesureSondeRepository" | "recupererToutesLesVariablesContenuUseCase"
    >,
  ) {}

  async run({ now = new Date() }: { now?: Date } = {}): Promise<boolean> {
    const { NEXT_PUBLIC_FF_BANDEAU_ALBERT_PERTURBE: bandeauEnabled } =
      await this.deps.recupererToutesLesVariablesContenuUseCase.run();
    if (!bandeauEnabled) return false;

    const latest = await this.deps.mesureSondeRepository.findLatest();
    return (
      latest !== null &&
      latest.status === $Enums.sonde_albert_status.PERTURBE &&
      isRecent({ createdAt: latest.createdAt, now })
    );
  }
}
