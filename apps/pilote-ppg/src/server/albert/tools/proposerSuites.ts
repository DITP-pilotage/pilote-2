import { tool, type JSONValue, type ModelMessage } from "ai";
import { z } from "zod";
import {
  ENCART_TOOLS,
  ENCART_SHOWN_REMINDER,
} from "@/server/albert/tools/encartInstructions";

export const PROPOSER_SUITES = "proposer_suites";

/** L'application coupe au-delà, quoi que le modèle propose (PIL-1950). */
export const NOMBRE_MAX_SUITES = 2;

export const proposerSuitesInputSchema = z.object({
  suites: z
    .array(
      z.object({
        label: z
          .string()
          .describe(
            "La demande complète, telle que l'utilisateur aurait pu l'écrire, avec son objet et son territoire : c'est ce texte qui t'est renvoyé quand il clique",
          ),
      }),
    )
    .min(1)
    .describe("Une ou deux suites concrètes"),
});

export type Suite = z.infer<typeof proposerSuitesInputSchema>["suites"][number];

export type ProposerSuitesOutput = {
  suites: Suite[];
  /** Un encart rédigé précède les suites dans la réponse en cours. */
  apres_encart?: true;
};

export const normaliser = (texte: string) =>
  texte
    .trim()
    .toLowerCase()
    .replace(/[\s?.!]+$/u, "");

function questionsPosees(messages: ModelMessage[]): Set<string> {
  return new Set(
    messages
      .filter((message) => message.role === "user")
      .flatMap((message) =>
        typeof message.content === "string"
          ? [message.content]
          : message.content.flatMap((part) =>
              part.type === "text" ? [part.text] : [],
            ),
      )
      .map(normaliser),
  );
}

/**
 * Ce que l'application garde des suites du modèle : sans doublon, sans
 * reprendre une question déjà posée dans la conversation, deux au plus.
 */
export function suitesEligibles<S extends Suite>({
  suites,
  messages,
}: {
  suites: S[];
  messages: ModelMessage[];
}): S[] {
  const dejaPosees = questionsPosees(messages);
  const retenues = new Set<string>();

  return suites
    .filter((suite) => {
      const cle = normaliser(suite.label);
      if (cle.length === 0 || dejaPosees.has(cle) || retenues.has(cle)) {
        return false;
      }
      retenues.add(cle);
      return true;
    })
    .slice(0, NOMBRE_MAX_SUITES);
}

/** Un encart a été affiché depuis la dernière demande de l'utilisateur. */
export function encartShownInTurn({
  messages,
}: {
  messages: ModelMessage[];
}): boolean {
  const derniereDemande = messages.findLastIndex(
    (message) => message.role === "user",
  );
  return messages
    .slice(derniereDemande + 1)
    .some(
      (message) =>
        message.role === "tool" &&
        message.content.some(
          (part) =>
            part.type === "tool-result" && ENCART_TOOLS.includes(part.toolName),
        ),
    );
}

export function suitesToModelOutput({
  output,
}: {
  output: ProposerSuitesOutput;
}): { type: "json"; value: JSONValue } {
  return {
    type: "json",
    value: output.apres_encart
      ? { suites: output.suites, consigne: ENCART_SHOWN_REMINDER }
      : { suites: output.suites },
  };
}

export const proposerSuitesTool = tool<
  z.infer<typeof proposerSuitesInputSchema>,
  ProposerSuitesOutput,
  Record<string, never>
>({
  description: `Affiche sous ta réponse une ou deux suites, en boutons : des demandes que l'utilisateur peut faire ensuite, d'un clic.
- Appelle-le une fois tes données reçues, avant d'écrire ta réponse.
- Puis écris ta réponse comme si les boutons n'existaient pas : ni les suites, ni d'invitation à choisir. Ta dernière phrase porte sur les données.
- Seulement pour une réponse construite avec tes outils de données, et seulement si une suite aide à approfondir la demande ou à exploiter les résultats.
- Jamais avec clarify_with_choices.`,
  inputSchema: proposerSuitesInputSchema,
  execute: async ({ suites }, { messages }): Promise<ProposerSuitesOutput> => ({
    suites: suitesEligibles({ suites, messages }),
    ...(encartShownInTurn({ messages }) && { apres_encart: true as const }),
  }),
  toModelOutput: suitesToModelOutput,
});
