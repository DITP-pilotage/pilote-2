import {
  formatCount,
  formatMsPerToken,
  formatSeconds,
  isSlow,
  msPerOutputToken,
} from "@/components/PagePanelAdministrateur/Albert/turnCostFormat";

describe("turnCostFormat", () => {
  test("écrit une durée en secondes, à une décimale", () => {
    // When
    const duration = formatSeconds({ ms: 25340 });

    // Then
    expect(duration).toEqual("25,3 s");
  });

  test("sépare les milliers d'un nombre de tokens", () => {
    // When
    const tokens = formatCount({ value: 48200 });

    // Then
    expect(tokens).toEqual("48 200");
  });

  test("écrit une vitesse en millisecondes par token", () => {
    // When
    const speed = formatMsPerToken({ value: 13.96 });

    // Then
    expect(speed).toEqual("14 ms");
  });

  test("calcule le temps d'attente du modèle par token écrit", () => {
    // When
    const speed = msPerOutputToken({
      modelResponseMs: 17360,
      totalOutputTokens: 1240,
    });

    // Then
    expect(speed).toEqual(14);
  });

  test("ne calcule pas de vitesse sans token écrit", () => {
    // When
    const speed = msPerOutputToken({
      modelResponseMs: 300,
      totalOutputTokens: 0,
    });

    // Then
    expect(speed).toEqual(null);
  });

  test("tient pour lente une vitesse au-delà de 12 ms par token écrit", () => {
    // When
    const verdicts = [12, 12.1, null].map((value) => isSlow({ value }));

    // Then
    expect(verdicts).toEqual([false, true, false]);
  });
});
