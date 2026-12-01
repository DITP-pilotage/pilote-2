import { filtrerLesTerritoires, genererContenuCsv } from "@/client/utils/csv";

describe("filtrerLesTerritoires", () => {
  it("ne retourne que les territoires applicables présents dans la liste d'export", () => {
    // Given
    const donnees = [
      { territoireCode: "DEP-01", estApplicable: true },
      { territoireCode: "DEP-02", estApplicable: true },
      { territoireCode: "DEP-03", estApplicable: false },
      { territoireCode: "DEP-04", estApplicable: null },
    ];

    // When
    const result = filtrerLesTerritoires(donnees, [
      "DEP-01",
      "DEP-02",
      "DEP-03",
    ]);

    // Then
    expect(result).toEqual([
      { territoireCode: "DEP-01", estApplicable: true },
      { territoireCode: "DEP-02", estApplicable: true },
    ]);
  });

  it("retourne un tableau vide si aucun territoire ne correspond", () => {
    // Given
    const donnees = [{ territoireCode: "DEP-01", estApplicable: true }];

    // When
    const result = filtrerLesTerritoires(donnees, ["DEP-99"]);

    // Then
    expect(result).toEqual([]);
  });
});

describe("genererContenuCsv", () => {
  it("génère un CSV avec BOM UTF-8, séparateur ; et valeurs entre guillemets", () => {
    // Given
    const lignes = [
      ["Territoire", "Taux d'avancement", "Date"],
      ["Ain", "42", "01/01/2025"],
    ];

    // When
    const result = genererContenuCsv(lignes);

    // Then
    expect(result).toEqual(
      '\uFEFF"Territoire";"Taux d\'avancement";"Date"\n"Ain";"42";"01/01/2025"',
    );
  });

  it("échappe les guillemets doubles internes en les doublant", () => {
    // Given
    const lignes = [['valeur "entre" guillemets']];

    // When
    const result = genererContenuCsv(lignes);

    // Then
    expect(result).toEqual('\uFEFF"valeur ""entre"" guillemets"');
  });

  it.each([
    ['=HYPERLINK("https://exemple.invalid";"Source")'],
    ["+SOMME(A1:A2)"],
    ["-2+3"],
    ["@SOMME(A1:A2)"],
  ])(
    "préfixe d'une apostrophe la cellule %s, qu'un tableur prendrait pour une formule",
    (cellule) => {
      // When
      const result = genererContenuCsv([[cellule]]);

      // Then
      expect(result).toEqual(`﻿"'${cellule.replace(/"/g, '""')}"`);
    },
  );

  it("laisse les nombres négatifs tels quels", () => {
    // Given
    const lignes = [["-3,5", "-1 234 %", "-0.25", "+12"]];

    // When
    const result = genererContenuCsv(lignes);

    // Then
    expect(result).toEqual('﻿"-3,5";"-1 234 %";"-0.25";"+12"');
  });

  it("génère un CSV avec uniquement la ligne d'en-têtes quand les lignes sont vides", () => {
    // Given
    const lignes = [["Territoire", "Taux d'avancement", "Date"]];

    // When
    const result = genererContenuCsv(lignes);

    // Then
    expect(result).toEqual('\uFEFF"Territoire";"Taux d\'avancement";"Date"');
  });
});
