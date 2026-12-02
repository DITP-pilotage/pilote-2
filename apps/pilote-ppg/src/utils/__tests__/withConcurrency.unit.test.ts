import { describe, expect, it } from "vitest";
import { withConcurrency } from "@/utils/withConcurrency";

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe("withConcurrency", () => {
  it("rend les résultats dans l'ordre des appels, quel que soit l'ordre de fin", async () => {
    // When
    const results = await withConcurrency(
      [30, 1, 15].map((ms) => async () => {
        await wait(ms);
        return `${ms} ms`;
      }),
      3,
    );

    // Then
    expect(results).toEqual(["30 ms", "1 ms", "15 ms"]);
  });

  it("ne lance jamais plus d'appels à la fois que la limite", async () => {
    // Given
    let running = 0;
    let maxRunning = 0;

    // When
    await withConcurrency(
      Array.from({ length: 12 }, () => async () => {
        running += 1;
        maxRunning = Math.max(maxRunning, running);
        await wait(2);
        running -= 1;
      }),
      4,
    );

    // Then
    expect(maxRunning).toBe(4);
  });

  it("rejette avec la première erreur", async () => {
    // When
    const result = withConcurrency(
      [0, 1, 2].map((item) => async () => {
        if (item === 1) throw new Error("échec du deuxième");
        await wait(2);
        return item;
      }),
      2,
    );

    // Then
    await expect(result).rejects.toThrow("échec du deuxième");
  });

  it("rend une liste vide sans rien lancer", async () => {
    // When
    const results = await withConcurrency([], 4);

    // Then
    expect(results).toEqual([]);
  });
});
