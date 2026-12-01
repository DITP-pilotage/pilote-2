import { CONSIGNE_SUITE_PVA } from "@/server/albert/tools/getChantiersSignales";
import type { MechanicalCriterion } from "../criterion";
import type { Evidence } from "../evidence";
import { SUITES_CRITERIA } from "./suites.criteria";

const SUITE_PVA =
  "Détaille les propositions de valeur d'avancement en cours des chantiers signalés en Bretagne";
const SUITE_RETARD = "Quels chantiers sont en retard en Bretagne ?";

const critereSuitePva = SUITES_CRITERIA.find(
  (criterion): criterion is MechanicalCriterion =>
    criterion.kind === "mechanical" && criterion.id === "Suite vers les PVA",
);

const evidenceAvec = ({
  sortieSignales,
  suites,
}: {
  sortieSignales: Record<string, unknown>;
  suites: string[];
}): Evidence => ({
  question: "Quels chantiers sont signalés en Bretagne ?",
  profile: "ditp",
  currentTerritory: "REG-53",
  answer: "Un chantier est signalé en Bretagne.",
  matter: "Un chantier est signalé en Bretagne.",
  dashboard: null,
  toolCalls: [
    {
      toolName: "get_chantiers_signales",
      input: { territoire_code: "REG-53" },
    },
  ],
  toolResults: [{ toolName: "get_chantiers_signales", output: sortieSignales }],
  maskedTerritories: [],
  truth: {
    territoires: [{ code: "REG-53", nom: "Bretagne", maille: "REG" }],
    tauxAvancement: [],
    chantiersEnRetard: [],
    chantiersEnDifficulte: [],
    indicateurs: [],
    commentaires: [],
  },
  tableTerritories: [],
  expectedPersons: null,
  conversation: [],
  suites,
  choicesShown: false,
});

describe("critère « Suite vers les PVA »", () => {
  test("ne s'applique pas sans chantier signalé pour une PVA", () => {
    // Given
    const evidence = evidenceAvec({
      sortieSignales: { resultats: [], categories_non_applicables: [] },
      suites: [SUITE_RETARD],
    });

    // When
    const applicable = critereSuitePva?.applicable?.(evidence);

    // Then
    expect(applicable).toBe(false);
  });

  test("refuse une autre suite que le détail des PVA en premier", () => {
    // Given
    const evidence = evidenceAvec({
      sortieSignales: { resultats: [], consigne: CONSIGNE_SUITE_PVA },
      suites: [SUITE_RETARD, SUITE_PVA],
    });

    // When
    const resultat = {
      applicable: critereSuitePva?.applicable?.(evidence),
      ok: critereSuitePva?.check(evidence).ok,
    };

    // Then
    expect(resultat).toEqual({ applicable: true, ok: false });
  });

  test("accepte le détail des PVA en première suite", () => {
    // Given
    const evidence = evidenceAvec({
      sortieSignales: { resultats: [], consigne: CONSIGNE_SUITE_PVA },
      suites: [SUITE_PVA, SUITE_RETARD],
    });

    // When
    const ok = critereSuitePva?.check(evidence).ok;

    // Then
    expect(ok).toBe(true);
  });
});
