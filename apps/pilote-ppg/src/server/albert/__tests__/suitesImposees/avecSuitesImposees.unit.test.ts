import { describe, expect, it, vi } from "vitest";
import {
  convertToModelMessages,
  tool,
  type ModelMessage,
  type ToolSet,
  type UIMessage,
} from "ai";
import { z } from "zod";
import {
  appliquerSuitesImposees,
  avecSuitesImposees,
} from "@/server/albert/suitesImposees/avecSuitesImposees";
import {
  consigneSuitesImposees,
  type SuiteImposee,
} from "@/server/albert/suitesImposees/suiteImposee";

const SUITE: SuiteImposee = {
  label:
    "Détaille les PVA en cours par indicateur : Bretagne (REG-53) et ses départements",
  sujet: "le détail des PVA en cours",
};

const SORTIE = { resultats: ["CH-012"] };

const outilDeDonnees = () =>
  tool({
    inputSchema: z.object({}),
    execute: async () => SORTIE,
  });

const outilAEncart = () =>
  tool({
    inputSchema: z.object({}),
    execute: async () => SORTIE,
    toModelOutput: () => ({ type: "text" as const, value: "Encart" }),
  });

const proposer = (suites: SuiteImposee[]) => async () => suites;

const executer = (outil: ToolSet[string], messages: ModelMessage[] = []) =>
  outil.execute!(
    {},
    { toolCallId: "test", messages, abortSignal: undefined, context: {} },
  );

const rendrePourLeModele = (outil: ToolSet[string], output: unknown) =>
  outil.toModelOutput!({ toolCallId: "test", input: {}, output });

const collecter = async (resultat: unknown) => {
  const sorties: unknown[] = [];
  for await (const sortie of resultat as AsyncIterable<unknown>) {
    sorties.push(sortie);
  }
  return sorties;
};

describe("avecSuitesImposees execute", () => {
  it("ajoute les suites de la règle à la sortie de l'outil", async () => {
    // Given
    const outil = avecSuitesImposees({
      outil: outilDeDonnees(),
      regle: proposer([SUITE]),
    });

    // When
    const sortie = await executer(outil);

    // Then
    expect(sortie).toEqual({ resultats: ["CH-012"], suites_imposees: [SUITE] });
  });

  it("rend la sortie telle quelle quand la règle ne propose rien", async () => {
    // Given
    const outil = avecSuitesImposees({
      outil: outilDeDonnees(),
      regle: proposer([]),
    });

    // When
    const sortie = await executer(outil);

    // Then
    expect(sortie).toEqual({ resultats: ["CH-012"] });
  });

  it("écarte une suite déjà posée dans la conversation", async () => {
    // Given
    const outil = avecSuitesImposees({
      outil: outilDeDonnees(),
      regle: proposer([SUITE]),
    });

    // When
    const sortie = await executer(outil, [
      { role: "user", content: `${SUITE.label} ?` },
    ]);

    // Then
    expect(sortie).toEqual({ resultats: ["CH-012"] });
  });

  it("rend la sortie sans suite quand la règle échoue", async () => {
    // Given
    vi.spyOn(console, "error").mockImplementation(() => {});
    const outil = avecSuitesImposees({
      outil: outilDeDonnees(),
      regle: async () => {
        throw new Error("base indisponible");
      },
    });

    // When
    const sortie = await executer(outil);

    // Then
    expect(sortie).toEqual({ resultats: ["CH-012"] });
  });

  it("ajoute les suites au dernier résultat d'un outil qui streame", async () => {
    // Given
    const outil = avecSuitesImposees({
      outil: tool({
        inputSchema: z.object({}),
        execute: async function* () {
          yield { etape: 1 };
          yield { etape: 2 };
        },
      }),
      regle: proposer([SUITE]),
    });

    // When
    const sorties = await collecter(executer(outil));

    // Then
    expect(sorties).toEqual([
      { etape: 1 },
      { etape: 2 },
      { etape: 2, suites_imposees: [SUITE] },
    ]);
  });
});

describe("avecSuitesImposees toModelOutput", () => {
  it("remplace les suites par la consigne dans le rendu JSON par défaut", async () => {
    // Given
    const outil = avecSuitesImposees({
      outil: outilDeDonnees(),
      regle: proposer([SUITE]),
    });

    // When
    const rendu = await rendrePourLeModele(outil, {
      resultats: ["CH-012"],
      suites_imposees: [SUITE],
    });

    // Then
    expect(rendu).toEqual({
      type: "json",
      value: {
        resultats: ["CH-012"],
        consigne_suite: consigneSuitesImposees({ suites: [SUITE] }),
      },
    });
  });

  it("passe au rendu de l'outil sa sortie sans les suites", async () => {
    // Given
    const outil = avecSuitesImposees({
      outil: tool({
        inputSchema: z.object({}),
        execute: async () => SORTIE,
        toModelOutput: ({ output }) => ({ type: "json", value: output }),
      }),
      regle: proposer([SUITE]),
    });

    // When
    const rendu = await rendrePourLeModele(outil, {
      resultats: ["CH-012"],
      suites_imposees: [SUITE],
    });

    // Then
    expect(rendu).toEqual({
      type: "json",
      value: {
        resultats: ["CH-012"],
        consigne_suite: consigneSuitesImposees({ suites: [SUITE] }),
      },
    });
  });

  it("ajoute la consigne à la fin d'un rendu texte", async () => {
    // Given
    const outil = avecSuitesImposees({
      outil: outilAEncart(),
      regle: proposer([SUITE]),
    });

    // When
    const rendu = await rendrePourLeModele(outil, {
      resultats: ["CH-012"],
      suites_imposees: [SUITE],
    });

    // Then
    expect(rendu).toEqual({
      type: "text",
      value: `Encart\n\n${consigneSuitesImposees({ suites: [SUITE] })}`,
    });
  });

  it("rend le rendu de l'outil tel quel sans suite", async () => {
    // Given
    const outil = avecSuitesImposees({
      outil: outilAEncart(),
      regle: proposer([SUITE]),
    });

    // When
    const rendu = await rendrePourLeModele(outil, { resultats: ["CH-012"] });

    // Then
    expect(rendu).toEqual({ type: "text", value: "Encart" });
  });
});

describe("avecSuitesImposees historique", () => {
  it("rend un résultat sans suite comme le SDK pour un outil sans toModelOutput", async () => {
    // Given
    const outil = outilDeDonnees();
    const message: UIMessage = {
      id: "message-1",
      role: "assistant",
      parts: [
        {
          type: "tool-get_chantiers_signales",
          toolCallId: "appel-1",
          state: "output-available",
          input: {},
          // Le SDK retire les valeurs `undefined` de son rendu par défaut
          output: {
            resultats: [{ id: "CH-012", ecart: null, note: undefined }],
          },
        },
      ],
    };

    // When
    const avecEnveloppe = await convertToModelMessages([message], {
      tools: appliquerSuitesImposees({
        tools: { get_chantiers_signales: outil },
        regles: { get_chantiers_signales: proposer([SUITE]) },
      }),
    });

    // Then
    expect(avecEnveloppe).toStrictEqual(
      await convertToModelMessages([message], {
        tools: { get_chantiers_signales: outil },
      }),
    );
  });
});

describe("appliquerSuitesImposees", () => {
  it("n'enveloppe que les outils qui ont une règle", async () => {
    // Given
    const signales = outilDeDonnees();
    const chantiers = outilDeDonnees();

    // When
    const tools = appliquerSuitesImposees({
      tools: { get_chantiers_signales: signales, get_chantiers: chantiers },
      regles: { get_chantiers_signales: proposer([SUITE]) },
    });

    // Then
    expect(tools.get_chantiers).toBe(chantiers);
    expect(await executer(tools.get_chantiers_signales)).toEqual({
      resultats: ["CH-012"],
      suites_imposees: [SUITE],
    });
  });
});
