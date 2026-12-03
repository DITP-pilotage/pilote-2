import { afterEach, describe, expect, test, vi } from "vitest";
import { mock } from "vitest-mock-extended";
import { Albert } from "@/server/albert/Albert";
import { createSearchChantiersTool } from "@/server/albert/tools/searchChantiers";
import type {
  ChantierIdentiteResult,
  GetChantiersIdentiteQuery,
} from "@/server/chantiers/query/GetChantiersIdentiteQuery";

const buildTool = ({
  chantiers,
  chantiersAccessibles,
}: {
  chantiers: ChantierIdentiteResult[];
  chantiersAccessibles: string[];
}) => {
  const chantiersQuery = mock<GetChantiersIdentiteQuery>({
    execute: async () => chantiers,
  });
  return createSearchChantiersTool({
    getChantiersIdentiteQuery: chantiersQuery,
  })({ chantiersAccessibles });
};
const executeTool = (
  tool: ReturnType<ReturnType<typeof createSearchChantiersTool>>,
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

const chantier = (id: string, nom: string): ChantierIdentiteResult => ({
  id,
  nom,
  axe: "Axe",
  ppg: "PPG",
  ministeres: ["Ministère"],
});

describe("createSearchChantiersTool execute", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("renvoie une liste vide quand aucun chantier n'est accessible", async () => {
    // Given
    const tool = buildTool({ chantiers: [], chantiersAccessibles: [] });

    // When
    const result = await executeTool(tool, "les VSS");

    // Then
    expect(result).toEqual({
      chantiers: [],
      reasoning: "Aucun chantier accessible pour cet utilisateur.",
    });
  });

  test("résout un nom exact de chantier sans consulter le LLM", async () => {
    // Given
    const appelLLM = vi.spyOn(Albert, "generateStructuredOutput");
    const tool = buildTool({
      chantiers: [
        chantier("CH-014", "Réduire la mortalité routière"),
        chantier("CH-015", "Développer les énergies renouvelables"),
      ],
      chantiersAccessibles: ["CH-014", "CH-015"],
    });

    // When
    const result = await executeTool(tool, "Réduire la mortalité routière");

    // Then
    expect(result).toEqual({
      chantiers: [{ id: "CH-014", nom: "Réduire la mortalité routière" }],
      reasoning: "Correspondance exacte avec le référentiel.",
    });
    expect(appelLLM).not.toHaveBeenCalled();
  });

  test("filtre les identifiants hallucinés par le sous-agent", async () => {
    // Given
    vi.spyOn(Albert, "generateStructuredOutput").mockResolvedValue({
      chantiers: [
        { id: "CH-001", nom: "Réel" },
        { id: "CH-999", nom: "Halluciné" },
      ],
      reasoning: "test",
    });
    const tool = buildTool({
      chantiers: [chantier("CH-001", "Réel")],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, "quelque chose");

    // Then
    expect(result).toEqual({
      chantiers: [{ id: "CH-001", nom: "Réel" }],
      reasoning: "test",
    });
  });

  test("transmet au sous-agent les chantiers sans axe ni regroupement PPG", async () => {
    // Given
    const appelLLM = vi
      .spyOn(Albert, "generateStructuredOutput")
      .mockResolvedValue({ chantiers: [], reasoning: "test" });
    const tool = buildTool({
      chantiers: [chantier("CH-001", "Réel")],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    await executeTool(tool, "logement");

    // Then
    expect(appelLLM).toHaveBeenCalledWith(
      expect.objectContaining({
        prompt: `logement

<chantiers>
[{"id":"CH-001","nom":"Réel","ministeres":["Ministère"]}]
</chantiers>`,
      }),
    );
  });

  test("renvoie une sortie vide avec les instructions _vide quand le sous-agent ne matche rien", async () => {
    // Given
    vi.spyOn(Albert, "generateStructuredOutput").mockResolvedValue({
      chantiers: [],
      reasoning: "Aucune correspondance",
    });
    const tool = buildTool({
      chantiers: [chantier("CH-001", "Réel")],
      chantiersAccessibles: ["CH-001"],
    });

    // When
    const result = await executeTool(tool, "rien");

    // Then
    expect(result).toEqual({
      chantiers: [],
      reasoning: "Aucune correspondance",
    });
  });
});
