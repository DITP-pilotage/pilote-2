import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import type { AlbertConversation } from "@/components/_commons/ChatUI/createAlbertConversation";
import { buildChantierUrl } from "@/components/_commons/ChatUI/buildChantierUrl";
import { ChantierLinksProvider } from "@/components/_commons/ChatUI/ChantierLinksContext";
import { clsxm } from "@/utils/clsxm";
import { ChatContextProvider } from "@/components/_commons/ChatUI/ChatContext";
import { UserMessage } from "@/components/_commons/ChatUI/UserMessage";
import { AssistantMessage } from "@/components/_commons/ChatUI/AssistantMessage";
import { SignatureAssistant } from "@/components/_commons/ChatUI/SignatureAssistant";
import { EvaluationReponse } from "@/components/_commons/ChatUI/EvaluationReponse";
import { ErreurReponse } from "@/components/_commons/ChatUI/ErreurReponse";
import { ChatInputForm } from "@/components/_commons/ChatUI/ChatInputForm";
import { chatMarkdownStyles } from "@/components/_commons/ChatUI/chatMarkdownStyles";
import {
  afficherAttenteReponse,
  deriverEtatAssistant,
} from "@/components/_commons/ChatUI/deriverEtatAssistant";
import { PiloteUIMessage } from "@/server/albert/PiloteUIMessage";
import { ChatEmptyState } from "@/components/_commons/ChatUI/ChatEmptyState";
import { libelleContexte } from "@/components/_commons/ChatUI/versContexteAffiche";
import type {
  ChatScenario,
  ChatScenarioGroup,
  ChatScenarios,
  ContexteAccueil,
} from "@/components/_commons/ChatUI/ChatEmptyState";
import { Icone } from "@/components/_commons/Icone";
import { MapPin2Icon } from "@/components/_commons/Icones/MapPin2Icon";
import { ArrowDownCircleIcon } from "@/components/_commons/Icones/ArrowDownCircleIcon";
import {
  lastLlmCallId,
  llmCallIdOf,
  questionType,
  type PropositionOrigin,
} from "@/components/_commons/ChatUI/assistantEvents";
import {
  useAssistantTracking,
  type AssistantEvent,
} from "@/components/_commons/ChatUI/useAssistantTracking";
import { usePrefetchPersons } from "@/components/_commons/ChatUI/persons/usePrefetchPersons";

export type { ChatScenario, ChatScenarioGroup, ChatScenarios };

export const ChatUI = ({
  conversation,
  placeholder = "Posez votre question...",
  className = "h-[calc(100vh-200px)]",
  scenarios,
  contexteAccueil,
  tracked = false,
}: {
  conversation: AlbertConversation;
  placeholder?: string;
  className?: string;
  scenarios?: ChatScenarios;
  contexteAccueil?: ContexteAccueil;
  tracked?: boolean;
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const userHasScrolledRef = useRef(false);
  const prevMessageCountRef = useRef(0);
  const hasScrolledOnceRef = useRef(false);
  const fillInputRef = useRef<
    ((text: string, proposition?: PropositionOrigin) => void) | null
  >(null);
  // L'utilisateur a remonté le fil pendant qu'Albert répond : on n'auto-scrolle
  // plus et on lui propose de revenir en bas.
  const [decroche, setDecroche] = useState(false);

  const { messages, sendMessage, status, error, stop, regenerate } =
    useChat<PiloteUIMessage>({
      chat: conversation.chat,
      experimental_throttle: 250,
    });
  const enCours = status === "submitted" || status === "streaming";
  usePrefetchPersons({ messages, enabled: enCours });
  const trackAssistant = useAssistantTracking();

  const track = useCallback(
    (event: AssistantEvent) => {
      if (!tracked) return;
      trackAssistant({
        ...event,
        dimensions: {
          conversation_id: conversation.chat.id,
          ...event.dimensions,
        },
      });
    },
    [tracked, trackAssistant, conversation],
  );

  const sendTrackedMessage = useCallback(
    ({
      text,
      proposition,
    }: {
      text: string;
      proposition?: PropositionOrigin;
    }) => {
      if (proposition) {
        track({
          action: "submit",
          name: "prompt_proposition.send",
          dimensions: {
            proposition_id: proposition.id,
            proposition_mode: proposition.mode,
          },
        });
      }
      track({
        action: "submit",
        name: "question.send",
        dimensions: {
          type_question: questionType({
            previousMessages: conversation.chat.messages,
            fromProposition: proposition !== undefined,
          }),
        },
      });
      void sendMessage({ text });
    },
    [track, conversation, sendMessage],
  );

  const stopTracked = useCallback(() => {
    track({
      action: "stop",
      name: "answer.stop",
      dimensions: { llm_call_id: lastLlmCallId(conversation.chat.messages) },
    });
    void stop();
  }, [track, conversation, stop]);

  const retry = useCallback(() => {
    track({
      action: "retry",
      name: "answer.retry",
      dimensions: { llm_call_id: lastLlmCallId(conversation.chat.messages) },
    });
    void regenerate();
  }, [track, conversation, regenerate]);

  useEffect(() => {
    if (messages.length === 0) return;

    if (messages.length !== prevMessageCountRef.current) {
      userHasScrolledRef.current = false;
      setDecroche(false);
      prevMessageCountRef.current = messages.length;
    }

    if (userHasScrolledRef.current) return;

    const container = scrollContainerRef.current;
    if (!container) return;

    const isInitialRender = !hasScrolledOnceRef.current;
    hasScrolledOnceRef.current = true;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: isInitialRender || status !== "ready" ? "instant" : "smooth",
    });
  }, [messages, status]);

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 50;

    userHasScrolledRef.current = !isNearBottom;
    setDecroche(!isNearBottom);
  }, []);

  const suivreLaReponse = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    userHasScrolledRef.current = false;
    setDecroche(false);
    container.scrollTop = container.scrollHeight;
  }, []);

  const fillInput = useCallback(
    (text: string, proposition?: PropositionOrigin) => {
      fillInputRef.current?.(text, proposition);
    },
    [],
  );

  const chantierLinkOptions = useMemo(() => {
    const context = {
      territoireCode: conversation.requestBody.agentContext?.territoireCode,
      jalon: conversation.requestBody.agentContext?.jalon,
    };
    return {
      buildUrl: (chantierId: string) =>
        buildChantierUrl({ chantierId, context }),
    };
  }, [conversation]);

  return (
    <ChatContextProvider
      error={error}
      fillInput={fillInput}
      sendMessage={sendTrackedMessage}
      status={status}
      stop={stopTracked}
      track={track}
    >
      <ChantierLinksProvider options={chantierLinkOptions}>
        <div className={clsxm("@container flex flex-col bg-white", className)}>
          <style>{chatMarkdownStyles}</style>

          <div className="relative min-h-0 flex-1">
            <div
              className="h-full overflow-y-auto"
              onScroll={handleScroll}
              ref={scrollContainerRef}
            >
              <div className="mx-auto flex min-h-full max-w-6xl flex-col px-4 pb-4 pt-7">
                {messages.length === 0 && (
                  <ChatEmptyState
                    contexte={contexteAccueil}
                    scenarios={scenarios}
                  />
                )}

                <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
                  {contexteAccueil && messages.length > 0 ? (
                    <span className="inline-flex h-6 items-center gap-1.5 self-start border border-dsfr-blue-france-925 bg-dsfr-blue-france-950 px-2 text-xs font-medium leading-4 text-primary">
                      <Icone className="h-3.5 w-3.5" icone={MapPin2Icon} />
                      {libelleContexte(contexteAccueil)}
                    </span>
                  ) : null}
                  {messages.map((message, index) => {
                    const estDernier = index === messages.length - 1;

                    if (message.role === "user") {
                      return (
                        <div className="flex justify-end" key={message.id}>
                          <UserMessage message={message} />
                        </div>
                      );
                    }

                    return (
                      <AssistantMessage
                        afficherChoix={estDernier && status === "ready"}
                        etat={
                          estDernier
                            ? deriverEtatAssistant({ message, status })
                            : null
                        }
                        evaluation={
                          estDernier && status === "ready" ? (
                            <EvaluationReponse
                              chatId={conversation.chat.id}
                              llmCallId={llmCallIdOf(message)}
                            />
                          ) : undefined
                        }
                        isStreaming={estDernier && enCours}
                        key={message.id}
                        message={message}
                      />
                    );
                  })}

                  {afficherAttenteReponse({ status, messages }) && (
                    <SignatureAssistant etat="reflechit" />
                  )}

                  {error && (
                    <ErreurReponse
                      message={error.message}
                      onReessayer={retry}
                    />
                  )}
                </div>
              </div>
            </div>

            {decroche && enCours && (
              <button
                className="absolute bottom-4 left-1/2 inline-flex h-8 -translate-x-1/2 items-center gap-1.5 bg-dsfr-grey-50 px-3 text-xs font-medium text-white shadow-md hover:bg-dsfr-grey-200"
                onClick={suivreLaReponse}
                type="button"
              >
                <Icone
                  className="h-3.5 w-3.5 text-current"
                  icone={ArrowDownCircleIcon}
                />
                Suivre la réponse
              </button>
            )}
          </div>

          <ChatInputForm
            draft={conversation.draft}
            fillInputRef={fillInputRef}
            placeholder={placeholder}
          />
        </div>
      </ChantierLinksProvider>
    </ChatContextProvider>
  );
};
