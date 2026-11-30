import type { Maille } from "@prisma/client";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Albert } from "@/server/albert/Albert";
import { createSearchTerritoiresTool } from "@/server/albert/tools/searchTerritoires";
import type {
  GetTerritoiresIdentiteQuery,
  TerritoireIdentiteResult,
} from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";

const buildTool = (territoires: TerritoireIdentiteResult[]) => {
  const query = {
    execute: vi.fn().mockResolvedValue(territoires),
  } as unknown as GetTerritoiresIdentiteQuery;
  return createSearchTerritoiresTool({ getTerritoiresIdentiteQuery: query })();
};

const executeTool = (
  tool: ReturnType<ReturnType<typeof createSearchTerritoiresTool>>,
  query: string,
) =>
  tool.execute!(
    { query },
    {
      toolCallId: "test",
      messages: [],
      abortSignal: undefined,
      context: {},
    },
  );

const territoire = (
  code: string,
  nom: string,
  maille: Maille,
): TerritoireIdentiteResult => ({
  code,
  nom,
  maille,
  code_parent: null,
});

describe("createSearchTerritoiresTool execute", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("filtre les codes hallucinés par le sous-agent", async () => {
    // Given
    vi.spyOn(Albert, "generateStructuredOutput").mockResolvedValue({
      territoires: [
        { code: "REG-53", nom: "Bretagne", maille: "regionale" },
        { code: "REG-99", nom: "Inventé", maille: "regionale" },
      ],
      reasoning: "test",
    });
    const tool = buildTool([
      territoire("REG-53", "Bretagne", "regionale" as Maille),
    ]);

    // When
    const result = await executeTool(tool, "les Bretons");

    // Then
    expect(result).toEqual({
      territoires: [{ code: "REG-53", nom: "Bretagne", maille: "regionale" }],
      reasoning: "test",
    });
  });

  test("résout des noms exacts de territoires sans consulter le LLM", async () => {
    // Given
    const appelLLM = vi.spyOn(Albert, "generateStructuredOutput");
    const tool = buildTool([
      territoire("REG-53", "Bretagne", "REG"),
      territoire("DEPT-33", "Gironde", "DEPT"),
      territoire("DEPT-59", "Nord", "DEPT"),
    ]);

    // When
    const result = await executeTool(tool, "le Nord et la Gironde");

    // Then
    expect(result).toEqual({
      territoires: [
        { code: "DEPT-59", nom: "Nord", maille: "DEPT" },
        { code: "DEPT-33", nom: "Gironde", maille: "DEPT" },
      ],
      reasoning: "Correspondance exacte avec le référentiel.",
    });
    expect(appelLLM).not.toHaveBeenCalled();
  });

  test("renvoie une sortie vide avec les instructions _vide quand le sous-agent ne matche rien", async () => {
    // Given
    vi.spyOn(Albert, "generateStructuredOutput").mockResolvedValue({
      territoires: [],
      reasoning: "Aucune correspondance",
    });
    const tool = buildTool([
      territoire("REG-53", "Bretagne", "regionale" as Maille),
    ]);

    // When
    const result = await executeTool(tool, "Pas un territoire");

    // Then
    expect(result).toEqual({
      territoires: [],
      reasoning: "Aucune correspondance",
    });
  });
});
