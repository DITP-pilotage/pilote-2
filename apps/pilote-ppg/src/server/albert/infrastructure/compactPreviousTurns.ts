import type { ModelMessage } from "ai";
import type { JSONObject, JSONValue } from "@ai-sdk/provider";
import { abridgedText, isLargeResult } from "@/server/albert/tools/largeResult";

const isObject = (value: JSONValue | undefined): value is JSONObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isList = (value: JSONValue | undefined): value is readonly JSONValue[] =>
  Array.isArray(value);

const items = (value: JSONValue | undefined) => (isList(value) ? value : []);

/** Applique `change` aux objets de la liste `key`, et garde tout le reste. */
const mapList = ({
  parent,
  key,
  change,
}: {
  parent: JSONObject;
  key: string;
  change: (item: JSONObject) => JSONObject;
}): JSONObject => ({
  ...parent,
  [key]: items(parent[key]).map((item) =>
    isObject(item) ? change(item) : item,
  ),
});

/** Une liste de chantiers, sans le texte des commentaires de synthèse longs. */
function abridgeChantiers(value: JSONObject): JSONObject {
  return mapList({
    parent: value,
    key: "resultats",
    change: (resultat) =>
      mapList({
        parent: resultat,
        key: "chantiers",
        change: (chantier) => {
          const { synthese } = chantier;
          if (!isObject(synthese) || typeof synthese.commentaire !== "string") {
            return chantier;
          }
          const chantierId = isObject(chantier.chantier)
            ? chantier.chantier.id
            : undefined;
          return {
            ...chantier,
            synthese: {
              ...synthese,
              commentaire: abridgedText({
                text: synthese.commentaire,
                recall: `rappelle get_chantiers avec chantier_ids ["${String(chantierId)}"] sur ce territoire`,
              }),
            },
          };
        },
      }),
  });
}

/** Les commentaires d'un chantier, sans le texte des versions longues. */
function abridgeCommentaires(value: JSONObject): JSONObject {
  return mapList({
    parent: value,
    key: "resultats",
    change: (resultat) =>
      mapList({
        parent: resultat,
        key: "commentaires",
        change: (commentaire) =>
          mapList({
            parent: commentaire,
            key: "versions",
            change: (version) =>
              typeof version.contenu === "string"
                ? {
                    ...version,
                    contenu: abridgedText({
                      text: version.contenu,
                      recall:
                        "rappelle get_chantier_commentaires sur ce chantier et ce territoire",
                    }),
                  }
                : version,
          }),
      }),
  });
}

/**
 * Les outils dont un résultat volumineux s'abrège. Un outil absent d'ici est
 * laissé tel quel.
 */
const ABRIDGERS: Record<string, (value: JSONObject) => JSONObject> = {
  get_chantiers: abridgeChantiers,
  get_chantier_commentaires: abridgeCommentaires,
};

function abridgeOutput({
  toolName,
  value,
}: {
  toolName: string;
  value: JSONValue;
}): JSONValue {
  const abridge = ABRIDGERS[toolName];
  if (!abridge || !isObject(value)) return value;
  if (!isLargeResult({ serialized: JSON.stringify(value) })) return value;
  return abridge(value);
}

/**
 * Abrège les résultats d'outils volumineux des tours précédents avant de les
 * rendre au modèle (PIL-2082) : leurs textes longs, les chiffres et les
 * personnes restent. Le contexte de la première étape grossissait d'un tour
 * à l'autre (16 300 tokens au premier tour, 24 100 au cinquième, 74 000 au
 * plus) parce que chaque résultat y restait en entier.
 *
 * Le tour en cours est intact : le modèle y lit ce qu'il vient de demander.
 * Seul ce qui lui est rendu change, ni l'affichage ni la conversation
 * enregistrée.
 */
export function compactPreviousTurns({
  messages,
}: {
  messages: ModelMessage[];
}): ModelMessage[] {
  const lastUserIndex = messages.findLastIndex(
    (message) => message.role === "user",
  );

  return messages.map((message, index) => {
    if (index >= lastUserIndex || message.role !== "tool") return message;

    return {
      ...message,
      content: message.content.map((part) => {
        if (part.type !== "tool-result" || part.output.type !== "json") {
          return part;
        }
        return {
          ...part,
          output: {
            ...part.output,
            value: abridgeOutput({
              toolName: part.toolName,
              value: part.output.value,
            }),
          },
        };
      }),
    };
  });
}
