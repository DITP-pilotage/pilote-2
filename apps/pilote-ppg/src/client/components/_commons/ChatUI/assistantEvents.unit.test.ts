import {
  answerOutcomeEvent,
  choicesPresentedEvent,
  copyExportNames,
  exportsAvailableEvents,
  linkEvent,
  lastLlmCallId,
  prefilledPropositionAfterEdit,
  propositionMode,
  propositionsShownEvent,
  questionType,
  suitesAffichees,
  suitesPresentedEvent,
} from "@/components/_commons/ChatUI/assistantEvents";
import type { PiloteUIMessage } from "@/server/albert/PiloteUIMessage";

const userMessage: PiloteUIMessage = {
  id: "m-1",
  role: "user",
  parts: [{ type: "text", text: "Bonjour" }],
};

const assistantMessage: PiloteUIMessage = {
  id: "m-2",
  role: "assistant",
  metadata: { llmCallId: "llm-1" },
  parts: [{ type: "text", text: "Bonjour !" }],
};

describe("propositionMode", () => {
  it("distingue l'envoi direct du préremplissage", () => {
    expect(propositionMode("send")).toBe("envoi_direct");
    expect(propositionMode("fill")).toBe("preremplissage");
  });
});

describe("propositionsShownEvent", () => {
  const scenario = {
    id: "synthese_territoire",
    label: "Synthèse",
    message: "Fais une synthèse",
    mode: "send",
  } as const;

  it("compte les propositions d'une liste", () => {
    const event = propositionsShownEvent({
      kind: "flat",
      scenarios: [scenario, { ...scenario, id: "chantiers_en_retard" }],
    });

    expect(event).toEqual({
      action: "view",
      name: "prompt_proposition.view",
      dimensions: { nombre_choix: 2 },
    });
  });

  it("compte les propositions de tous les groupes", () => {
    const event = propositionsShownEvent({
      kind: "grouped",
      groups: [
        { label: "Synthèses", scenarios: [scenario] },
        { label: "Vide", scenarios: [] },
        {
          label: "Comparaisons",
          scenarios: [
            { ...scenario, id: "comparer_territoire" },
            { ...scenario, id: "comparer_jalons" },
          ],
        },
      ],
    });

    expect(event).toEqual({
      action: "view",
      name: "prompt_proposition.view",
      dimensions: { nombre_choix: 3 },
    });
  });
});

describe("prefilledPropositionAfterEdit", () => {
  const proposition = {
    id: "comparer_territoire",
    mode: "preremplissage",
  } as const;

  it("garde la proposition quand son contenu est complété ou modifié", () => {
    expect(
      prefilledPropositionAfterEdit(proposition, "Compare Paris avec Lyon"),
    ).toBe(proposition);
    expect(prefilledPropositionAfterEdit(proposition, "Com")).toBe(proposition);
  });

  it.each(["", "   "])(
    "l'oublie une fois le contenu entièrement effacé (%j)",
    (input) => {
      expect(prefilledPropositionAfterEdit(proposition, input)).toBeUndefined();
    },
  );

  it("ne réattribue pas une saisie libre", () => {
    expect(prefilledPropositionAfterEdit(undefined, "Bonjour")).toBeUndefined();
  });
});

describe("questionType", () => {
  it.each([
    {
      previousMessages: [],
      fromProposition: false,
      attendu: "premiere_libre",
    },
    {
      previousMessages: [],
      fromProposition: true,
      attendu: "premiere_proposition",
    },
    {
      previousMessages: [userMessage, assistantMessage],
      fromProposition: false,
      attendu: "suivante",
    },
    {
      previousMessages: [userMessage, assistantMessage],
      fromProposition: true,
      attendu: "suivante",
    },
  ])(
    "$attendu après $previousMessages.length messages (proposition : $fromProposition)",
    ({ attendu, ...params }) => {
      expect(questionType(params)).toBe(attendu);
    },
  );

  it("reste une première question tant qu'aucune réponse n'est arrivée", () => {
    expect(
      questionType({ previousMessages: [userMessage], fromProposition: false }),
    ).toBe("premiere_libre");
  });
});

describe("lastLlmCallId", () => {
  it("lit l'appel LLM de la dernière réponse", () => {
    expect(lastLlmCallId([userMessage, assistantMessage])).toBe("llm-1");
  });

  it("n'en donne aucun tant que la réponse n'a pas commencé", () => {
    expect(lastLlmCallId([assistantMessage, userMessage])).toBeUndefined();
    expect(lastLlmCallId([])).toBeUndefined();
  });
});

describe("answerOutcomeEvent", () => {
  const params = { conversationId: "conv-1", message: assistantMessage };
  const dimensions = { conversation_id: "conv-1", llm_call_id: "llm-1" };

  it("compte une réponse aboutie", () => {
    expect(
      answerOutcomeEvent({ ...params, isAbort: false, isError: false }),
    ).toEqual({ action: "success", name: "answer.complete", dimensions });
  });

  it("compte une réponse en erreur", () => {
    expect(
      answerOutcomeEvent({ ...params, isAbort: false, isError: true }),
    ).toEqual({ action: "error", name: "answer.error", dimensions });
  });

  it("ne compte rien quand le flux est interrompu", () => {
    expect(
      answerOutcomeEvent({ ...params, isAbort: true, isError: false }),
    ).toBeNull();
  });
});

describe("choicesPresentedEvent", () => {
  const avecChoix: PiloteUIMessage = {
    ...assistantMessage,
    parts: [
      {
        type: "tool-clarify_with_choices",
        toolCallId: "call-1",
        state: "output-available",
        input: { question: "Quel territoire ?", choices: [] },
        output: {
          question: "Quel territoire ?",
          choices: [
            { label: "Paris", value: "paris" },
            { label: "Lyon", value: "lyon" },
            { label: "Lille", value: "lille" },
          ],
        },
      },
    ],
  };

  it("compte les options présentées", () => {
    expect(
      choicesPresentedEvent({ conversationId: "conv-1", message: avecChoix }),
    ).toEqual({
      action: "view",
      name: "response.choices",
      dimensions: {
        conversation_id: "conv-1",
        llm_call_id: "llm-1",
        nombre_choix: 3,
      },
    });
  });

  it("compte les choix renvoyés par get_indicateurs_a_completer", () => {
    // Given
    const avecClarification: PiloteUIMessage = {
      ...assistantMessage,
      parts: [
        {
          type: "tool-get_indicateurs_a_completer",
          toolCallId: "call-2",
          state: "output-available",
          input: { motifs: ["va"] },
          output: {
            clarification: {
              question: "Quelles valeurs ?",
              choices: [
                { label: "Valeurs d'avancement", value: "va" },
                { label: "Valeurs initiales", value: "vi" },
                { label: "Valeurs cibles", value: "vc" },
              ],
            },
          },
        },
      ],
    };

    // When
    const event = choicesPresentedEvent({
      conversationId: "conv-1",
      message: avecClarification,
    });

    // Then
    expect(event).toEqual({
      action: "view",
      name: "response.choices",
      dimensions: {
        conversation_id: "conv-1",
        llm_call_id: "llm-1",
        nombre_choix: 3,
      },
    });
  });

  it("ne compte rien sans question à choix", () => {
    expect(
      choicesPresentedEvent({
        conversationId: "conv-1",
        message: assistantMessage,
      }),
    ).toBeNull();
  });
});

describe("suitesPresentedEvent", () => {
  const partSuites = (labels: string[], toolCallId: string) => ({
    type: "tool-proposer_suites" as const,
    toolCallId,
    state: "output-available" as const,
    input: { suites: labels.map((label) => ({ label })) },
    output: { suites: labels.map((label) => ({ label })) },
  });

  it("compte les suites du dernier appel", () => {
    // Given
    const avecSuites: PiloteUIMessage = {
      ...assistantMessage,
      parts: [
        partSuites(["Synthèse de la Bretagne"], "call-1"),
        partSuites(
          ["Chantiers en retard en Bretagne", "Synthèse de la Bretagne"],
          "call-2",
        ),
      ],
    };

    // Then
    expect(
      suitesPresentedEvent({ conversationId: "conv-1", message: avecSuites }),
    ).toEqual({
      action: "view",
      name: "response.suites",
      dimensions: {
        conversation_id: "conv-1",
        llm_call_id: "llm-1",
        nombre_choix: 2,
      },
    });
  });

  it("ne compte rien sans suite", () => {
    expect(
      suitesPresentedEvent({
        conversationId: "conv-1",
        message: assistantMessage,
      }),
    ).toBeNull();
  });
});

describe("linkEvent", () => {
  it.each([
    { href: "/chantier/CH-001/NAT", name: "response.link.internal" },
    { href: "https://www.info.gouv.fr", name: "response.link.external" },
    { href: "//www.info.gouv.fr", name: "response.link.external" },
    { href: undefined, name: "response.link.external" },
  ])("classe $href en $name", ({ href, name }) => {
    expect(linkEvent(href)).toEqual({ action: "select", name });
  });
});

const dashboardPart: PiloteUIMessage["parts"][number] = {
  type: "tool-create_dashboard",
  toolCallId: "call-dashboard",
  state: "output-available",
  input: { task: "Synthèse", territoire_codes: ["NAT-FR"], jalons: [2026] },
  output: { titre: "Synthèse", containers: [] },
};

const encartPart = (termine: boolean): PiloteUIMessage["parts"][number] => ({
  type: "tool-rediger_synthese_territoire",
  toolCallId: `call-encart-${termine}`,
  state: "output-available",
  input: { territoire_code: "DEPT-59", jalon: 2025 },
  output: {
    type: "synthese",
    jalon: 2025,
    date_redaction: "2026-10-27",
    markdown: "# Synthèse pour le Nord",
    termine,
  },
});

describe("copyExportNames", () => {
  it("copie le texte d'une réponse sans dashboard", () => {
    expect(copyExportNames(assistantMessage)).toEqual(["export.text"]);
  });

  it("copie séparément le texte et l'image quand un dashboard est affiché", () => {
    expect(
      copyExportNames({
        ...assistantMessage,
        parts: [...assistantMessage.parts, dashboardPart],
      }),
    ).toEqual(["export.text", "export.dashboard_image"]);
  });

  it("ne propose rien sans texte ni dashboard", () => {
    expect(
      copyExportNames({
        ...assistantMessage,
        parts: [{ type: "text", text: "  " }],
      }),
    ).toEqual([]);
  });
});

describe("exportsAvailableEvents", () => {
  it("compte chaque copie possible d'une réponse avec dashboard", () => {
    const events = exportsAvailableEvents({
      conversationId: "conv-1",
      message: {
        ...assistantMessage,
        parts: [...assistantMessage.parts, dashboardPart],
      },
    });

    const dimensions = { conversation_id: "conv-1", llm_call_id: "llm-1" };
    expect(events).toEqual([
      { action: "view", name: "export.text", dimensions },
      { action: "view", name: "export.dashboard_image", dimensions },
    ]);
  });

  it("compte les exports d'un encart rédigé, pas d'un encart en cours", () => {
    const events = exportsAvailableEvents({
      conversationId: "conv-1",
      message: {
        ...assistantMessage,
        parts: [...assistantMessage.parts, encartPart(true), encartPart(false)],
      },
    });

    const dimensions = { conversation_id: "conv-1", llm_call_id: "llm-1" };
    expect(events).toEqual([
      { action: "view", name: "export.text", dimensions },
      { action: "view", name: "export.report_copy", dimensions },
      { action: "view", name: "export.report_pdf", dimensions },
    ]);
  });
});

describe("suitesAffichees", () => {
  const partSuites = (labels: string[]) => ({
    type: "tool-proposer_suites" as const,
    toolCallId: "call-suites",
    state: "output-available" as const,
    input: { suites: labels.map((label) => ({ label })) },
    output: { suites: labels.map((label) => ({ label })) },
  });
  const SUITE_PVA =
    "Détaille les PVA en cours par indicateur : Bretagne (REG-53) et ses départements";
  const partSignales = {
    type: "tool-get_chantiers_signales" as const,
    toolCallId: "call-signales",
    state: "output-available" as const,
    input: { territoire_code: "REG-53" },
    output: {
      resultats: [],
      categories_non_applicables: [],
      suites_imposees: [
        { label: SUITE_PVA, sujet: "le détail des PVA en cours" },
      ],
    },
  };

  it("place les suites imposées avant celles du modèle, deux au plus", () => {
    // When
    const suites = suitesAffichees([
      partSignales,
      partSuites([
        "Synthèse de la Bretagne",
        "Chantiers en retard en Bretagne",
      ]),
    ]);

    // Then
    expect(suites).toEqual([
      { label: SUITE_PVA },
      { label: "Synthèse de la Bretagne" },
    ]);
  });

  it("ne duplique pas une suite que le modèle reprend à la casse et à la ponctuation près", () => {
    // When
    const suites = suitesAffichees([
      partSignales,
      partSuites([`${SUITE_PVA.toLowerCase()} ?`, "Synthèse de la Bretagne"]),
    ]);

    // Then
    expect(suites).toEqual([
      { label: SUITE_PVA },
      { label: "Synthèse de la Bretagne" },
    ]);
  });

  it("affiche les suites imposées sans suite du modèle", () => {
    // When
    const suites = suitesAffichees([partSignales]);

    // Then
    expect(suites).toEqual([{ label: SUITE_PVA }]);
  });

  it("lit les suites imposées de n'importe quel outil", () => {
    // Given
    const partChantiers = {
      type: "tool-get_chantiers" as const,
      toolCallId: "call-chantiers",
      state: "output-available" as const,
      input: {
        perimetre: { type: "SELECTION" as const, territoire_codes: ["REG-53"] },
        jalon: 2026,
      },
      output: {
        resultats: [],
        suites_imposees: [
          {
            label: "Commentaires des chantiers en retard en Bretagne",
            sujet: "les commentaires des chantiers en retard",
          },
        ],
      },
    };

    // When
    const suites = suitesAffichees([partChantiers]);

    // Then
    expect(suites).toEqual([
      { label: "Commentaires des chantiers en retard en Bretagne" },
    ]);
  });

  it("ne renvoie rien sans aucune suite", () => {
    // When
    const suites = suitesAffichees([{ type: "text", text: "Bonjour" }]);

    // Then
    expect(suites).toBeNull();
  });
});
