import { describe, expect, it } from "vitest";
import type { ModelMessage } from "ai";
import {
  encartShownInTurn,
  suitesEligibles,
  suitesToModelOutput,
} from "@/server/albert/tools/proposerSuites";

const QUESTION_TAUX = "Quel est le taux d'avancement de la Bretagne ?";

const toolResultMessage = (toolName: string): ModelMessage => ({
  role: "tool",
  content: [
    {
      type: "tool-result",
      toolCallId: "appel-1",
      toolName,
      output: { type: "text", value: "résultat" },
    },
  ],
});

describe("suitesEligibles", () => {
  it("garde deux suites au plus", () => {
    // When
    const suites = suitesEligibles({
      suites: [
        { label: "Quels chantiers sont en retard en Bretagne ?" },
        { label: "Fais-moi la synthèse de la Bretagne" },
        { label: "Compare la Bretagne aux autres régions" },
      ],
      messages: [],
    });

    // Then
    expect(suites).toEqual([
      { label: "Quels chantiers sont en retard en Bretagne ?" },
      { label: "Fais-moi la synthèse de la Bretagne" },
    ]);
  });

  it("écarte une question déjà posée dans la conversation", () => {
    // Given
    const messages: ModelMessage[] = [
      { role: "user", content: QUESTION_TAUX },
      { role: "assistant", content: "Le taux est de 51 %." },
      {
        role: "user",
        content: [{ type: "text", text: "Et ses chantiers en retard ?" }],
      },
    ];

    // When
    const suites = suitesEligibles({
      suites: [
        { label: "quel est le taux d'avancement de la Bretagne" },
        { label: "Et ses chantiers en retard ?" },
        { label: "Fais-moi la synthèse de la Bretagne" },
      ],
      messages,
    });

    // Then
    expect(suites).toEqual([{ label: "Fais-moi la synthèse de la Bretagne" }]);
  });

  it("écarte les doublons et les libellés vides", () => {
    // When
    const suites = suitesEligibles({
      suites: [
        { label: "Fais-moi la synthèse de la Bretagne" },
        { label: "  " },
        { label: "Fais-moi la synthèse de la Bretagne." },
      ],
      messages: [],
    });

    // Then
    expect(suites).toEqual([{ label: "Fais-moi la synthèse de la Bretagne" }]);
  });
});

describe("encartShownInTurn", () => {
  it("reconnaît un encart rédigé depuis la dernière demande", () => {
    // Given
    const messages: ModelMessage[] = [
      { role: "user", content: "Fais-moi la synthèse de la Bretagne" },
      toolResultMessage("rediger_synthese_territoire"),
    ];

    // When
    const shown = encartShownInTurn({ messages });

    // Then
    expect(shown).toEqual(true);
  });

  it("ignore l'encart d'une demande précédente", () => {
    // Given
    const messages: ModelMessage[] = [
      { role: "user", content: "Fais-moi la synthèse de la Bretagne" },
      toolResultMessage("rediger_synthese_territoire"),
      { role: "assistant", content: "Voici la synthèse de la Bretagne." },
      { role: "user", content: QUESTION_TAUX },
      toolResultMessage("get_taux_avancement_territoire"),
    ];

    // When
    const shown = encartShownInTurn({ messages });

    // Then
    expect(shown).toEqual(false);
  });
});

describe("suitesToModelOutput", () => {
  const suites = [{ label: "Quels chantiers sont en retard en Bretagne ?" }];

  it("rend les suites seules après des données", () => {
    // When
    const rendu = suitesToModelOutput({ output: { suites } });

    // Then
    expect(rendu).toEqual({ type: "json", value: { suites } });
  });

  it("rappelle qu'une phrase suffit après un encart", () => {
    // When
    const rendu = suitesToModelOutput({
      output: { suites, apres_encart: true },
    });

    // Then
    expect(rendu).toEqual({
      type: "json",
      value: {
        suites,
        consigne:
          "L'encart est déjà affiché à l'utilisateur : ta réponse tient en une seule phrase, qui l'annonce, sans reprendre son contenu.",
      },
    });
  });
});
