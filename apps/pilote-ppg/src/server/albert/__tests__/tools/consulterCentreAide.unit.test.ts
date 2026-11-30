import { afterEach, describe, expect, test, vi } from "vitest";
import { mock } from "vitest-mock-extended";
import { Albert } from "@/server/albert/Albert";
import { createConsulterCentreAideTool } from "@/server/albert/tools/consulterCentreAide";
import type {
  EntreeSommaireCentreAide,
  GetSommaireCentreAideQuery,
} from "@/server/parametrage-centre-aide/queries/GetSommaireCentreAideQuery";

const entree = (id: string, titre: string): EntreeSommaireCentreAide => ({
  id,
  titre,
  chemin: ["Notions clés"],
  intertitres: [],
  url: `/centre-aide-pilote?article=${id}`,
  contenuMarkdown: `Contenu de ${titre}`,
});

const buildTool = ({ sommaire }: { sommaire: EntreeSommaireCentreAide[] }) => {
  const getSommaireCentreAideQuery = mock<GetSommaireCentreAideQuery>();
  getSommaireCentreAideQuery.execute.mockResolvedValue(sommaire);
  const tool = createConsulterCentreAideTool({ getSommaireCentreAideQuery })();
  return { tool, getSommaireCentreAideQuery };
};

const executeTool = (
  tool: ReturnType<ReturnType<typeof createConsulterCentreAideTool>>,
  question: string,
) =>
  tool.execute!(
    { question },
    { toolCallId: "test", messages: [], abortSignal: undefined, context: {} },
  );

const NON_TROUVE = {
  trouve: false,
  reponse: "",
  sources: [],
};

describe("createConsulterCentreAideTool execute", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("répond avec les pages réellement utilisées", async () => {
    // Given
    vi.spyOn(Albert, "generateStructuredOutput")
      .mockResolvedValueOnce({ ids: ["taux", "meteo"], reasoning: "test" })
      .mockResolvedValueOnce({
        trouve: true,
        reponse: "TA = (VA − VI) / (VC − VI)",
        sourcesIds: ["taux"],
      });
    const { tool } = buildTool({
      sommaire: [entree("taux", "Le taux"), entree("meteo", "La météo")],
    });

    // When
    const result = await executeTool(
      tool,
      "comment est calculé le taux d'avancement",
    );

    // Then
    expect(result).toEqual({
      trouve: true,
      reponse: "TA = (VA − VI) / (VC − VI)",
      sources: [
        {
          id: "taux",
          titre: "Le taux",
          chemin: ["Notions clés"],
          url: "/centre-aide-pilote?article=taux",
        },
      ],
    });
  });

  test("ne donne à lire que les pages du sommaire, au plus trois, lues une seule fois", async () => {
    // Given
    const appelLLM = vi
      .spyOn(Albert, "generateStructuredOutput")
      .mockResolvedValueOnce({
        ids: ["inventee", "p1", "p2", "p3", "p4"],
        reasoning: "test",
      })
      .mockResolvedValueOnce({ trouve: false, reponse: "", sourcesIds: [] });
    const { tool, getSommaireCentreAideQuery } = buildTool({
      sommaire: ["p1", "p2", "p3", "p4"].map((id) => entree(id, id)),
    });

    // When
    await executeTool(tool, "question");

    // Then
    expect(appelLLM.mock.calls[1][0].prompt)
      .toEqual(`<question>question</question>

<pages>
<page id="p1" titre="p1">
Contenu de p1
</page>
<page id="p2" titre="p2">
Contenu de p2
</page>
<page id="p3" titre="p3">
Contenu de p3
</page>
</pages>`);
    expect(getSommaireCentreAideQuery.execute).toHaveBeenCalledTimes(1);
  });

  test("ne consulte pas le LLM quand le centre d'aide est vide", async () => {
    // Given
    const appelLLM = vi.spyOn(Albert, "generateStructuredOutput");
    const { tool } = buildTool({ sommaire: [] });

    // When
    const result = await executeTool(tool, "question");

    // Then
    expect(result).toEqual(NON_TROUVE);
    expect(appelLLM).not.toHaveBeenCalled();
  });

  test("ne rédige pas de réponse quand aucune page n'est sélectionnée", async () => {
    // Given
    const appelLLM = vi
      .spyOn(Albert, "generateStructuredOutput")
      .mockResolvedValueOnce({ ids: [], reasoning: "hors sujet" });
    const { tool } = buildTool({
      sommaire: [entree("taux", "Le taux")],
    });

    // When
    const result = await executeTool(tool, "alertes par mail");

    // Then
    expect(result).toEqual(NON_TROUVE);
    expect(appelLLM).toHaveBeenCalledTimes(1);
  });

  test("bascule en non trouvé quand aucune source citée n'a été lue", async () => {
    // Given
    vi.spyOn(Albert, "generateStructuredOutput")
      .mockResolvedValueOnce({ ids: ["taux"], reasoning: "test" })
      .mockResolvedValueOnce({
        trouve: true,
        reponse: "Réponse sans source",
        sourcesIds: ["inventee"],
      });
    const { tool } = buildTool({
      sommaire: [entree("taux", "Le taux")],
    });

    // When
    const result = await executeTool(tool, "question");

    // Then
    expect(result).toEqual(NON_TROUVE);
  });

  test("bascule en non trouvé quand le sous-agent ne trouve pas", async () => {
    // Given
    vi.spyOn(Albert, "generateStructuredOutput")
      .mockResolvedValueOnce({ ids: ["taux"], reasoning: "test" })
      .mockResolvedValueOnce({
        trouve: false,
        reponse: "Une tentative",
        sourcesIds: ["taux"],
      });
    const { tool } = buildTool({
      sommaire: [entree("taux", "Le taux")],
    });

    // When
    const result = await executeTool(tool, "question");

    // Then
    expect(result).toEqual(NON_TROUVE);
  });

  test("ne liste qu'une fois une source citée deux fois", async () => {
    // Given
    vi.spyOn(Albert, "generateStructuredOutput")
      .mockResolvedValueOnce({ ids: ["taux"], reasoning: "test" })
      .mockResolvedValueOnce({
        trouve: true,
        reponse: "Réponse",
        sourcesIds: ["taux", "taux"],
      });
    const { tool } = buildTool({
      sommaire: [entree("taux", "Le taux")],
    });

    // When
    const result = await executeTool(tool, "question");

    // Then
    expect(result).toEqual({
      trouve: true,
      reponse: "Réponse",
      sources: [
        {
          id: "taux",
          titre: "Le taux",
          chemin: ["Notions clés"],
          url: "/centre-aide-pilote?article=taux",
        },
      ],
    });
  });
});
