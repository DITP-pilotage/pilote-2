import {
  uniteEtMois,
  valeurAffichee,
} from "@/components/_commons/ChatUI/detailPvaEnCours";

describe("uniteEtMois", () => {
  test("donne l'unité et un seul mois quand les deux valeurs portent sur le même", () => {
    expect(
      uniteEtMois({
        unite: "M€",
        date_valeur_avancement: "2025-12-01",
        date_valeur_proposee: "2025-12-01",
      }),
    ).toBe("M€ · 12/2025");
  });

  test("laisse le pourcentage aux valeurs et donne les deux mois quand ils diffèrent", () => {
    expect(
      uniteEtMois({
        unite: "Pourcentage",
        date_valeur_avancement: "2025-11-01",
        date_valeur_proposee: "2025-12-01",
      }),
    ).toBe("11/2025 → 12/2025");
  });

  test("donne le seul mois proposé sans valeur d'avancement", () => {
    expect(
      uniteEtMois({
        unite: "contrôles",
        date_valeur_avancement: null,
        date_valeur_proposee: "2025-12-01",
      }),
    ).toBe("contrôles · 12/2025");
  });
});

describe("valeurAffichee", () => {
  test("fait suivre la valeur du signe % quelle que soit la casse de l'unité", () => {
    expect([
      valeurAffichee(45.5, "pourcentage"),
      valeurAffichee(45.5, "Pourcentage"),
    ]).toEqual(["45,5 %", "45,5 %"]);
  });

  test("laisse les autres unités sous les valeurs", () => {
    expect(valeurAffichee(1250, "M€")).toBe("1 250");
  });
});
