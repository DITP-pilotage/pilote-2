import { tool } from "ai";
import { z } from "zod";

export const clarifyWithChoicesInputSchema = z.object({
  question: z
    .string()
    .describe("Question affichée en haut du panneau de choix"),
  choices: z
    .array(
      z.object({
        label: z
          .string()
          .describe(
            "La demande complète, telle que l'utilisateur aurait pu l'écrire, avec son objet et son territoire : c'est ce texte qui t'est renvoyé quand il clique",
          ),
        value: z
          .string()
          .describe("Valeur à renvoyer lorsque le bouton est cliqué"),
      }),
    )
    .min(2)
    .describe(
      "Options concrètes et réalisables entre lesquelles l'utilisateur doit trancher (2 à 4)",
    ),
});

export type ClarifyChoice = z.infer<
  typeof clarifyWithChoicesInputSchema
>["choices"][number];

export type ClarifyWithChoicesOutput = {
  question: string;
  choices: ClarifyChoice[];
};

export const clarifyWithChoicesTool = tool({
  description: `Affiche à l'utilisateur un encart de choix : une question et 2 à 4 options concrètes, réalisables telles quelles, chacune formulée comme la demande qu'il aurait pu écrire.
- \`question\` porte toute l'explication : n'écris pas de texte avant l'appel.
- Appelle-le seul : aucun outil de données dans le même tour, ni avant ni après.
- Jamais pour le type de valeurs à mettre à jour (« non à jour », « à mettre à jour », « à compléter ») : get_indicateurs_a_completer demande lui-même la précision.
- Jamais pour dire de quels responsables il s'agit (« les responsables du chantier », avec ou sans territoire) : get_personnes, avec le rôle responsables, demande lui-même la précision.`,
  inputSchema: clarifyWithChoicesInputSchema,
  execute: async ({
    question,
    choices,
  }): Promise<ClarifyWithChoicesOutput> => ({
    question,
    choices,
  }),
});
