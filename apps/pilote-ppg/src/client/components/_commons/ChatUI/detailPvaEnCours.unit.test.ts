import { uniteEtMois } from "@/components/_commons/ChatUI/detailPvaEnCours";

describe("uniteEtMois", () => {
  test("donne l'unité et un seul mois quand les deux valeurs portent sur le même", () => {
    expect(
      uniteEtMois({
        unite: "M€",
        date_valeur_avancement: "2025-12-01",
        date_valeur_proposee: "2025-12-01",
      }),
    ).toBe("M€ · déc. 2025");
  });

  test("laisse le pourcentage aux valeurs et donne les deux mois quand ils diffèrent", () => {
    expect(
      uniteEtMois({
        unite: "%",
        date_valeur_avancement: "2025-11-01",
        date_valeur_proposee: "2025-12-01",
      }),
    ).toBe("nov. → déc. 2025");
  });

  test("répète l'année quand elle change", () => {
    expect(
      uniteEtMois({
        unite: null,
        date_valeur_avancement: "2024-12-01",
        date_valeur_proposee: "2025-03-01",
      }),
    ).toBe("déc. 2024 → mars 2025");
  });

  test("donne le seul mois proposé sans valeur d'avancement", () => {
    expect(
      uniteEtMois({
        unite: "contrôles",
        date_valeur_avancement: null,
        date_valeur_proposee: "2025-12-01",
      }),
    ).toBe("contrôles · déc. 2025");
  });
});
