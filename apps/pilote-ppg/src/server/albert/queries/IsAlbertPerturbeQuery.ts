import { $Enums } from "@prisma/client";
import { isRecent } from "@/server/albert/domain/sondeStatus";
import type { Inject } from "@/server/albert/module";

/**
 * Faux si la sonde s'est arrêtée : une vieille mesure ne dit rien de l'état
 * présent (PIL-2122).
 */
export class IsAlbertPerturbeQuery {
  constructor(private readonly deps: Inject<"mesureSondeRepository">) {}

  async run({ now = new Date() }: { now?: Date } = {}): Promise<boolean> {
    const latest = await this.deps.mesureSondeRepository.findLatest();
    return (
      latest !== null &&
      latest.status === $Enums.sonde_albert_status.PERTURBE &&
      isRecent({ createdAt: latest.createdAt, now })
    );
  }
}
