import { describe, expect, test } from "vitest";
import {
  abridgedText,
  isLargeResult,
  LARGE_RESULT_CHARS,
} from "@/server/albert/tools/largeResult";

describe("isLargeResult", () => {
  test("ne tient pas pour volumineux un résultat à la taille du seuil", () => {
    // When
    const large = isLargeResult({ serialized: "a".repeat(LARGE_RESULT_CHARS) });

    // Then
    expect(large).toEqual(false);
  });

  test("tient pour volumineux un résultat au-delà du seuil", () => {
    // When
    const large = isLargeResult({
      serialized: "a".repeat(LARGE_RESULT_CHARS + 1),
    });

    // Then
    expect(large).toEqual(true);
  });
});

describe("abridgedText", () => {
  test("garde un texte court tel quel", () => {
    // When
    const text = abridgedText({
      text: "Deux postes restent vacants.",
      recall: "rappelle get_chantiers",
    });

    // Then
    expect(text).toEqual("Deux postes restent vacants.");
  });

  test("remplace un texte long par la façon de le relire", () => {
    // When
    const text = abridgedText({
      text: "Deux postes restent vacants. ".repeat(10),
      recall: 'rappelle get_chantiers avec chantier_ids ["CH-071"]',
    });

    // Then
    expect(text).toEqual(
      '[Texte abrégé : pour le lire en entier, rappelle get_chantiers avec chantier_ids ["CH-071"].]',
    );
  });
});
