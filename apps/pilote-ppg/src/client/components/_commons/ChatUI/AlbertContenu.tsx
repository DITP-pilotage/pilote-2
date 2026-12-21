import type { CurrentConversation } from "@/components/_commons/ChatUI/AlbertConversationProvider";
import { AlbertEnTete } from "@/components/_commons/ChatUI/AlbertEnTete";
import { BandeauAlbertPerturbe } from "@/components/_commons/ChatUI/BandeauAlbertPerturbe";
import { BandeauChangementContexte } from "@/components/_commons/ChatUI/BandeauChangementContexte";
import { ChatExperimentationBanner } from "@/components/_commons/ChatUI/ChatExperimentationBanner";
import { ChatUI } from "@/components/_commons/ChatUI/ChatUI";
import { versContexteAffiche } from "@/components/_commons/ChatUI/versContexteAffiche";

export const AlbertContenu = ({
  conversation,
  compact,
}: {
  conversation: CurrentConversation;
  compact: boolean;
}) => {
  const contexte = versContexteAffiche(conversation.agentContext);

  return (
    <>
      <AlbertEnTete conversation={conversation} />
      <BandeauAlbertPerturbe />
      <BandeauChangementContexte conversation={conversation} />
      <ChatUI
        className="min-h-0 flex-1"
        contexteAccueil={contexte}
        conversation={conversation}
        key={conversation.chat.id}
        placeholder={
          contexte?.chantierId
            ? "Posez une question sur ce chantier..."
            : contexte
              ? "Posez une question sur ce territoire..."
              : undefined
        }
        scenarios={conversation.scenarios}
        tracked
      />
      <ChatExperimentationBanner compact={compact} />
    </>
  );
};
