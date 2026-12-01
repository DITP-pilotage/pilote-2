import { describe, expect, it } from "vitest";
import { mapWithConcurrency } from "@/utils/mapWithConcurrency";

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe("mapWithConcurrency", () => {
  it("rend les résultats dans l'ordre des éléments, quel que soit l'ordre de fin", async () => {
    // When
    const results = await mapWithConcurrency({
      items: [30, 1, 15],
      limit: 3,
      run: async (ms) => {
        await wait(ms);
        return `${ms} ms`;
      },
    });

    // Then
    expect(results).toEqual(["30 ms", "1 ms", "15 ms"]);
  });

  it("ne lance jamais plus d'appels à la fois que la limite", async () => {
    // Given
    let running = 0;
    let maxRunning = 0;

    // When
    await mapWithConcurrency({
      items: Array.from({ length: 12 }, (_, index) => index),
      limit: 4,
      run: async () => {
        running += 1;
        maxRunning = Math.max(maxRunning, running);
        await wait(2);
        running -= 1;
      },
    });

    // Then
    expect(maxRunning).toBe(4);
  });

  it("rejette avec la première erreur et ne lance plus d'appel ensuite", async () => {
    // Given
    const started: number[] = [];

    // When
    const result = mapWithConcurrency({
      items: [0, 1, 2, 3, 4, 5],
      limit: 2,
      run: async (item) => {
        started.push(item);
        if (item === 1) throw new Error("échec du deuxième");
        await wait(2);
        return item;
      },
    });

    // Then
    await expect(result).rejects.toThrow("échec du deuxième");
    await wait(10);
    expect(started).toEqual([0, 1]);
  });

  it("rend une liste vide sans rien lancer", async () => {
    // When
    const results = await mapWithConcurrency({
      items: [],
      limit: 4,
      run: async () => "jamais",
    });

    // Then
    expect(results).toEqual([]);
  });
});
