import type {
  AnalyticsDimensions,
  AnalyticsEventName,
} from "@/client/analytics/schema";
import type { ChatScenarios } from "@/components/_commons/ChatUI/ChatEmptyState";
import type { AssistantEvent } from "@/components/_commons/ChatUI/useAssistantTracking";
import type { PiloteUIMessage } from "@/server/albert/PiloteUIMessage";
import type { ClarifyWithChoicesOutput } from "@/server/albert/tools/clarifyWithChoices";
import type { Suite } from "@/server/albert/tools/proposerSuites";
import { suitesDesSorties } from "@/server/albert/suitesImposees/suitesDesSorties";

export type PropositionOrigin = {
  id: string;
  mode: NonNullable<AnalyticsDimensions["proposition_mode"]>;
};

export const propositionMode = (
  mode: "send" | "fill",
): PropositionOrigin["mode"] =>
  mode === "send" ? "envoi_direct" : "preremplissage";

export const propositionsShownEvent = (
  scenarios: ChatScenarios,
): AssistantEvent => ({
  action: "view",
  name: "prompt_proposition.view",
  dimensions: {
    nombre_choix:
      scenarios.kind === "flat"
        ? scenarios.scenarios.length
        : scenarios.groups.reduce(
            (total, group) => total + group.scenarios.length,
            0,
          ),
  },
});

export const prefilledPropositionAfterEdit = (
  current: PropositionOrigin | undefined,
  input: string,
): PropositionOrigin | undefined => (input.trim() === "" ? undefined : current);

export const questionType = ({
  previousMessages,
  fromProposition,
}: {
  previousMessages: PiloteUIMessage[];
  fromProposition: boolean;
}): NonNullable<AnalyticsDimensions["type_question"]> => {
  if (previousMessages.some((message) => message.role === "assistant"))
    return "suivante";
  return fromProposition ? "premiere_proposition" : "premiere_libre";
};

export const llmCallIdOf = (
  message: PiloteUIMessage | undefined,
): string | undefined =>
  message?.role === "assistant" ? message.metadata?.llmCallId : undefined;

export const lastLlmCallId = (
  messages: PiloteUIMessage[],
): string | undefined => llmCallIdOf(messages.at(-1));

export const answerOutcomeEvent = ({
  conversationId,
  message,
  isAbort,
  isError,
}: {
  conversationId: string;
  message: PiloteUIMessage;
  isAbort: boolean;
  isError: boolean;
}): AssistantEvent | null => {
  if (isAbort) return null;
  const dimensions = {
    conversation_id: conversationId,
    llm_call_id: llmCallIdOf(message),
  };
  return isError
    ? { action: "error", name: "answer.error", dimensions }
    : { action: "success", name: "answer.complete", dimensions };
};

/** La question à choix présentée par l'un des deux outils qui en posent. */
export const choixPresentes = (
  part: PiloteUIMessage["parts"][number],
): ClarifyWithChoicesOutput | null => {
  if (
    part.type === "tool-clarify_with_choices" &&
    part.state === "output-available"
  )
    return part.output;
  if (
    part.type === "tool-get_indicateurs_a_completer" &&
    part.state === "output-available" &&
    "clarification" in part.output
  )
    return part.output.clarification;
  return null;
};

export const choicesPresentedEvent = ({
  conversationId,
  message,
}: {
  conversationId: string;
  message: PiloteUIMessage;
}): AssistantEvent | null => {
  const choix = (message.parts ?? []).map(choixPresentes).find(Boolean);
  if (!choix) return null;
  return {
    action: "view",
    name: "response.choices",
    dimensions: {
      conversation_id: conversationId,
      llm_call_id: llmCallIdOf(message),
      nombre_choix: choix.choices.length,
    },
  };
};

type SortieOutilPart = Extract<
  PiloteUIMessage["parts"][number],
  { type: `tool-${string}`; state: "output-available" }
>;

const estSortieOutil = (
  part: PiloteUIMessage["parts"][number],
): part is SortieOutilPart =>
  part.type.startsWith("tool-") &&
  "state" in part &&
  part.state === "output-available";

/**
 * Les boutons sous la réponse : les suites imposées par les outils, puis
 * celles du modèle, sans doublon, deux au plus.
 */
export const suitesAffichees = (
  parts: PiloteUIMessage["parts"],
): Suite[] | null => {
  const suites = suitesDesSorties({
    sorties: parts.filter(estSortieOutil).map((part) => ({
      toolName: part.type.slice("tool-".length),
      output: part.output,
    })),
  });
  return suites.length > 0 ? suites : null;
};

export const suitesPresentedEvent = ({
  conversationId,
  message,
}: {
  conversationId: string;
  message: PiloteUIMessage;
}): AssistantEvent | null => {
  const suites = suitesAffichees(message.parts ?? []);
  if (!suites) return null;
  return {
    action: "view",
    name: "response.suites",
    dimensions: {
      conversation_id: conversationId,
      llm_call_id: llmCallIdOf(message),
      nombre_choix: suites.length,
    },
  };
};

export const isInternalHref = (href: string | undefined): href is string =>
  href !== undefined && href.startsWith("/") && !href.startsWith("//");

export const linkEvent = (href: string | undefined): AssistantEvent => ({
  action: "select",
  name: isInternalHref(href)
    ? "response.link.internal"
    : "response.link.external",
});

export const helpCenterLinkEvent: AssistantEvent = {
  action: "select",
  name: "response.help_center.link",
};

export const helpCenterContactEvent: AssistantEvent = {
  action: "select",
  name: "response.help_center.contact",
};

type ExportName = Extract<AnalyticsEventName, `export.${string}`>;

export const copyExportNames = (message: PiloteUIMessage): ExportName[] => {
  const parts = message.parts ?? [];
  const hasText = parts.some(
    (part) => part.type === "text" && part.text.trim().length > 0,
  );
  const hasDashboard = parts.some(
    (part) =>
      part.type === "tool-create_dashboard" &&
      part.state === "output-available",
  );
  return [
    ...(hasText ? (["export.text"] as const) : []),
    ...(hasDashboard ? (["export.dashboard_image"] as const) : []),
  ];
};

export const exportsAvailableEvents = ({
  conversationId,
  message,
}: {
  conversationId: string;
  message: PiloteUIMessage;
}): AssistantEvent[] => {
  // Un encart rédigé se copie ou se télécharge en PDF : c'est le rapport (PIL-1900)
  const reports = (message.parts ?? []).flatMap((part) =>
    (part.type === "tool-rediger_synthese_territoire" ||
      part.type === "tool-rediger_comparaison_territoires" ||
      part.type === "tool-rediger_synthese_chantier") &&
    part.state === "output-available" &&
    part.output.termine &&
    !part.output.acces_refuse
      ? (["export.report_copy", "export.report_pdf"] as const)
      : [],
  );
  return [...copyExportNames(message), ...reports].map((name) => ({
    action: "view",
    name,
    dimensions: {
      conversation_id: conversationId,
      llm_call_id: llmCallIdOf(message),
    },
  }));
};
