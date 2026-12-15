import { configuration } from "@/config";
import type { TeamNotifier } from "@/server/albert/domain/TeamNotifier";
import { envoieMessageTchap } from "@/server/utils/notification-tchap";

/** N'envoie rien hors production, comme les autres rapports Tchap. */
export class TchapTeamNotifier implements TeamNotifier {
  notify({ message }: { message: string }): void {
    const { scalingoEnvironment, tchap } = configuration();
    if (scalingoEnvironment !== "PROD") return;

    envoieMessageTchap(
      message,
      tchap.baseUrl,
      tchap.roomIdAlbert,
      tchap.accessToken,
    );
  }
}
