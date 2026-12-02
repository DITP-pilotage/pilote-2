import { isDeepStrictEqual } from "node:util";
import type { AgentTurn, ObservedToolCall, OptionInterdite } from "./types";

/**
 * Scorer de sélection d'outils.
 *
 * Écrit à la main plutôt qu'en réutilisant `toolCallAccuracy` d'Evalite :
 * celui-ci compare les arguments par `deepEqual` sur l'objet ENTIER. Une
 * attente partielle comme `{ view: "en_retard" }` ne matcherait jamais l'appel
 * réel, qui porte aussi `perimetre` et `jalon` — elle plafonnerait à 0,5 à
 * vie, ce qui se lirait comme une régression alors que c'est l'attente qui est
 * mal écrite.
 *
 * Ici, un appel correspond s'il porte AU MOINS les arguments attendus, comparés
 * par valeur, à toute profondeur : `perimetre: { type: "SELECTION" }` accepte
 * n'importe quelle sélection. Un argument tableau doit contenir AU MOINS les
 * valeurs attendues : `types: ["freins_a_lever"]` accepte un appel qui demande
 * aussi d'autres types. Exception : les clés de `CLES_ENSEMBLE_EXACT`
 * (`motifs`) se comparent comme un ensemble exact, sans tenir compte de
 * l'ordre : `motifs: ["va"]` refuse un appel qui demande aussi `vi` et `vc`,
 * car ajouter un motif change le sens de la demande.
 *
 * La sélection en sous-ensemble tolère les appels en trop : sans `forbidden`,
 * un cas négatif passerait même si l'agent appelle aussi l'outil qu'il ne
 * devait pas appeler. Un seul outil interdit appelé suffit à noter 0.
 *
 * Même logique pour les options de `clarify_with_choices` : appeler l'outil ne
 * dit pas si ce qu'il propose est réalisable. Une seule option dont le libellé
 * correspond à une option interdite suffit à noter 0.
 */
export function scoreExpectedTools({
  output,
  expected,
  forbidden = [],
  optionsInterdites = [],
}: {
  output: AgentTurn;
  expected: ObservedToolCall[] | undefined;
  forbidden?: string[];
  optionsInterdites?: OptionInterdite[];
}) {
  const { score, verdict } = juger({
    output,
    expectedCalls: expected,
    forbidden,
    optionsInterdites,
  });

  // Affiché sous le score dans l'UI : ce que le cas attendait, au même format
  // que la colonne « Outils appelés », pour comparer sans ouvrir le fichier.
  return {
    score,
    metadata: {
      verdict,
      attendus:
        expected === undefined ? "aucune attente" : expected.map(describe),
      interdits: forbidden,
    },
  };
}

function juger({
  output,
  expectedCalls,
  forbidden,
  optionsInterdites,
}: {
  output: AgentTurn;
  expectedCalls: ObservedToolCall[] | undefined;
  forbidden: string[];
  optionsInterdites: OptionInterdite[];
}) {
  const forbiddenCalled = [
    ...new Set(
      output.toolCalls
        .map((call) => call.toolName)
        .filter((toolName) => forbidden.includes(toolName)),
    ),
  ];

  if (forbiddenCalled.length > 0) {
    return {
      score: 0,
      verdict: `outils interdits appelés : ${forbiddenCalled.join(", ")}`,
    };
  }

  const optionsProposees = trouverOptionsInterdites({
    output,
    optionsInterdites,
  });

  if (optionsProposees.length > 0) {
    return {
      score: 0,
      verdict: `options interdites proposées : ${optionsProposees
        .map(({ label, raison }) => `« ${label} » (${raison})`)
        .join(", ")}`,
    };
  }

  // Un cas négatif peut ne rien exiger : seul compte l'outil qu'il interdit.
  if (expectedCalls === undefined) {
    return { score: 1, verdict: "aucun outil interdit appelé" };
  }

  if (expectedCalls.length === 0) {
    const calledTools = output.toolCalls.map((call) => call.toolName);

    return {
      score: calledTools.length === 0 ? 1 : 0,
      verdict:
        calledTools.length === 0
          ? "aucun outil appelé, conforme"
          : `outils appelés à tort : ${calledTools.join(", ")}`,
    };
  }

  const missing = expectedCalls.filter(
    (expectedCall) =>
      !output.toolCalls.some((call) => matches(call, expectedCall)),
  );

  return {
    score: (expectedCalls.length - missing.length) / expectedCalls.length,
    verdict:
      missing.length === 0
        ? "tous les appels attendus sont présents"
        : `manquants : ${missing.map(describe).join(", ")}`,
  };
}

function trouverOptionsInterdites({
  output,
  optionsInterdites,
}: {
  output: AgentTurn;
  optionsInterdites: OptionInterdite[];
}) {
  const labels = output.toolCalls
    .filter((call) => call.toolName === "clarify_with_choices")
    .flatMap((call) => {
      const { choices } = (call.input ?? {}) as {
        choices?: { label?: unknown }[];
      };
      return (choices ?? []).map((choice) => String(choice.label ?? ""));
    });

  return labels.flatMap((label) =>
    optionsInterdites
      .filter(({ motif }) => new RegExp(motif, "i").test(label))
      .map(({ raison }) => ({ label, raison })),
  );
}

function matches(call: ObservedToolCall, expectedCall: ObservedToolCall) {
  if (call.toolName !== expectedCall.toolName) return false;
  if (expectedCall.input === undefined) return true;

  return matchesValue(call.input ?? {}, expectedCall.input);
}

const estUnObjet = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const CLES_ENSEMBLE_EXACT = ["motifs"];

// Pour un seul élément, le modèle écrit la valeur sans tableau, et l'outil
// accepte les deux écritures : `roles: "responsables"` vaut `["responsables"]`.
const CLES_VALEUR_OU_LISTE = ["roles"];

function matchesValue(
  actual: unknown,
  expected: unknown,
  key?: string,
): boolean {
  if (
    Array.isArray(expected) &&
    typeof actual === "string" &&
    key !== undefined &&
    CLES_VALEUR_OU_LISTE.includes(key)
  ) {
    return matchesValue([actual], expected, key);
  }

  if (Array.isArray(expected) && Array.isArray(actual)) {
    if (key !== undefined && CLES_ENSEMBLE_EXACT.includes(key)) {
      return (
        new Set(actual).size === new Set(expected).size &&
        expected.every((expectedItem) => actual.includes(expectedItem))
      );
    }

    return expected.every((expectedItem) =>
      actual.some((actualItem) => matchesValue(actualItem, expectedItem)),
    );
  }

  if (estUnObjet(expected) && estUnObjet(actual)) {
    return Object.entries(expected).every(([key, value]) =>
      matchesValue(actual[key], value, key),
    );
  }

  return isDeepStrictEqual(actual, expected);
}

function describe(call: ObservedToolCall) {
  return call.input === undefined
    ? call.toolName
    : `${call.toolName}(${JSON.stringify(call.input)})`;
}
