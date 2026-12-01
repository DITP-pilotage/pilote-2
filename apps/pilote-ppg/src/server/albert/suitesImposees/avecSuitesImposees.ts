import type { JSONValue, ModelMessage, Tool, ToolSet } from "ai";
import { suitesEligibles } from "@/server/albert/tools/proposerSuites";
import {
  consigneSuitesImposees,
  SUITES_IMPOSEES,
  type RegleSuitesImposees,
  type ReglesSuitesImposees,
  type SuiteImposee,
} from "@/server/albert/suitesImposees/suiteImposee";

type Outil = ToolSet[string];

type RenduPourLeModele = Awaited<
  ReturnType<NonNullable<Tool["toModelOutput"]>>
>;

type ParametresDuRendu = Parameters<NonNullable<Tool["toModelOutput"]>>[0];

const estObjet = (valeur: unknown): valeur is Record<string, unknown> =>
  typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);

const estFlux = (valeur: unknown): valeur is AsyncIterable<unknown> =>
  typeof valeur === "object" &&
  valeur !== null &&
  Symbol.asyncIterator in valeur;

/** Le rendu du SDK pour un outil sans `toModelOutput`. */
const renduParDefaut = (output: unknown): RenduPourLeModele =>
  typeof output === "string"
    ? { type: "text", value: output }
    : {
        type: "json",
        value: JSON.parse(JSON.stringify(output ?? null)) as JSONValue,
      };

function avecConsigne({
  rendu,
  consigne,
}: {
  rendu: RenduPourLeModele;
  consigne: string;
}): RenduPourLeModele {
  if (rendu.type === "json" && estObjet(rendu.value)) {
    return {
      type: "json",
      value: { ...rendu.value, consigne_suite: consigne },
    };
  }
  if (rendu.type === "text") {
    return { type: "text", value: `${rendu.value}\n\n${consigne}` };
  }
  return rendu;
}

/**
 * Applique à un outil la règle de ses suites imposées. `execute` ajoute à la
 * sortie les suites éligibles (sans doublon, sans reprendre une question déjà
 * posée) ; pour un outil qui streame, le dernier résultat est rendu une fois
 * de plus avec elles, le SDK prenant la dernière valeur pour résultat final.
 * `toModelOutput` les remplace par une consigne : le modèle ne lit jamais
 * leur libellé.
 *
 * Une règle en échec ne prive pas l'utilisateur de la réponse de l'outil :
 * la sortie est rendue sans suite.
 */
export function avecSuitesImposees({
  outil,
  regle,
}: {
  outil: Outil;
  regle: RegleSuitesImposees<never, never>;
}): Outil {
  const { execute, toModelOutput } = outil;
  if (!execute) return outil;

  const suitesDe = async ({
    input,
    output,
    messages,
  }: {
    input: unknown;
    output: unknown;
    messages: ModelMessage[];
  }): Promise<SuiteImposee[]> => {
    try {
      const suites = await regle({
        input: input as never,
        output: output as never,
      });
      return suitesEligibles({ suites, messages });
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error("Échec de la règle des suites imposées :", error);
      return [];
    }
  };

  const avecSuites = (output: unknown, suites: SuiteImposee[]) =>
    suites.length > 0 && estObjet(output)
      ? { ...output, [SUITES_IMPOSEES]: suites }
      : output;

  return {
    ...outil,
    execute: (input, options) => {
      const resultat = execute(input, options);
      if (estFlux(resultat)) {
        return (async function* () {
          let derniere: unknown;
          for await (const sortie of resultat) {
            derniere = sortie;
            yield sortie;
          }
          const suites = await suitesDe({
            input,
            output: derniere,
            messages: options.messages,
          });
          if (suites.length > 0) yield avecSuites(derniere, suites);
        })();
      }
      return (async () => {
        const sortie = await resultat;
        const suites = await suitesDe({
          input,
          output: sortie,
          messages: options.messages,
        });
        return avecSuites(sortie, suites);
      })();
    },
    toModelOutput: async (options: ParametresDuRendu) => {
      const rendre = async (output: unknown) =>
        toModelOutput
          ? await toModelOutput({ ...options, output })
          : renduParDefaut(output);

      if (!estObjet(options.output) || !(SUITES_IMPOSEES in options.output)) {
        return rendre(options.output);
      }
      const { [SUITES_IMPOSEES]: suites, ...sortie } = options.output;
      return avecConsigne({
        rendu: await rendre(sortie),
        consigne: consigneSuitesImposees({ suites: suites as SuiteImposee[] }),
      });
    },
  };
}

export function appliquerSuitesImposees({
  tools,
  regles,
}: {
  tools: ToolSet;
  regles: ReglesSuitesImposees;
}): ToolSet {
  return Object.fromEntries(
    Object.entries(tools).map(([nom, outil]) => {
      const regle = regles[nom as keyof ReglesSuitesImposees];
      return [nom, regle ? avecSuitesImposees({ outil, regle }) : outil];
    }),
  );
}
