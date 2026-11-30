import { describe, expect, test } from "vitest";
import type { ModelMessage } from "ai";
import type { JSONValue } from "@ai-sdk/provider";
import { compactPreviousTurns } from "@/server/albert/infrastructure/compactPreviousTurns";

const LONG_COMMENT = "Le comité de pilotage a recensé 35 dossiers. ".repeat(20);
const DIRECTEUR = "@[personne:0b3c1f2e-8a4d-4c6b-9e1f-2a3b4c5d6e7f]";

const chantier = ({
  id,
  commentaire,
}: {
  id: string;
  commentaire: string;
}) => ({
  chantier: { id, nom: `Chantier ${id}`, directeurs_projet: [DIRECTEUR] },
  ecart: -14,
  niveau_de_confiance: "Objectifs compromis",
  synthese: { commentaire, date_commentaire: "2026-01-12" },
});

const chantiers = ({ commentaire }: { commentaire: string }) => ({
  resultats: [
    {
      territoire_code: "REG-53",
      territoire_nom: "Bretagne",
      chantiers: Array.from({ length: 12 }, (_, index) =>
        chantier({ id: `CH-0${index + 10}`, commentaire }),
      ),
    },
  ],
  total: 12,
});

const commentaires = ({ contenu }: { contenu: string }) => ({
  chantier_nom: "Chantier CH-010",
  resultats: [
    {
      territoire_code: "REG-53",
      territoire_nom: "Bretagne",
      chantier_id: "CH-010",
      commentaires: [
        {
          type: "commentaires_sur_les_donnees",
          versions: Array.from({ length: 12 }, (_, index) => ({
            date_publication: `2026-${String(index + 1).padStart(2, "0")}-01`,
            contenu,
            auteur: DIRECTEUR,
          })),
        },
      ],
    },
  ],
  types_non_accessibles: [],
});

const toolTurn = ({
  toolName,
  value,
}: {
  toolName: string;
  value: JSONValue;
}): ModelMessage[] => [
  {
    role: "assistant",
    content: [
      { type: "tool-call", toolCallId: "appel-1", toolName, input: {} },
    ],
  },
  {
    role: "tool",
    content: [
      {
        type: "tool-result",
        toolCallId: "appel-1",
        toolName,
        output: { type: "json", value },
      },
    ],
  },
  { role: "assistant", content: "Voici la liste." },
];

const user = (content: string): ModelMessage => ({ role: "user", content });

const toolValues = (messages: ModelMessage[]) =>
  messages.flatMap((message) =>
    message.role === "tool"
      ? message.content.flatMap((part) =>
          part.type === "tool-result" && part.output.type === "json"
            ? [part.output.value]
            : [],
        )
      : [],
  );

describe("compactPreviousTurns", () => {
  test("remplace les commentaires de synthèse longs d'une liste de chantiers volumineuse d'un tour précédent, et garde les chiffres et les personnes", () => {
    // Given
    const messages = [
      user("Quels sont les chantiers en retard en Bretagne ?"),
      ...toolTurn({
        toolName: "get_chantiers",
        value: chantiers({ commentaire: LONG_COMMENT }),
      }),
      user("Lequel a le plus grand retard ?"),
    ];

    // When
    const compacted = compactPreviousTurns({ messages });

    // Then
    expect(toolValues(compacted)).toEqual([
      {
        resultats: [
          {
            territoire_code: "REG-53",
            territoire_nom: "Bretagne",
            chantiers: Array.from({ length: 12 }, (_, index) => ({
              chantier: {
                id: `CH-0${index + 10}`,
                nom: `Chantier CH-0${index + 10}`,
                directeurs_projet: [DIRECTEUR],
              },
              ecart: -14,
              niveau_de_confiance: "Objectifs compromis",
              synthese: {
                commentaire: `[Texte abrégé : pour le lire en entier, rappelle get_chantiers avec chantier_ids ["CH-0${index + 10}"] sur ce territoire.]`,
                date_commentaire: "2026-01-12",
              },
            })),
          },
        ],
        total: 12,
      },
    ]);
  });

  test("remplace le texte des versions longues des commentaires volumineux d'un tour précédent", () => {
    // Given
    const messages = [
      user("Quels sont les commentaires du CH-010 en Bretagne ?"),
      ...toolTurn({
        toolName: "get_chantier_commentaires",
        value: commentaires({ contenu: LONG_COMMENT }),
      }),
      user("Qui les a rédigés ?"),
    ];

    // When
    const compacted = compactPreviousTurns({ messages });

    // Then
    expect(toolValues(compacted)).toEqual([
      {
        ...commentaires({
          contenu:
            "[Texte abrégé : pour le lire en entier, rappelle get_chantier_commentaires sur ce chantier et ce territoire.]",
        }),
      },
    ]);
  });

  test("laisse intact le résultat du tour en cours", () => {
    // Given
    const messages = [
      user("Quels sont les chantiers en retard en Bretagne ?"),
      ...toolTurn({
        toolName: "get_chantiers",
        value: chantiers({ commentaire: LONG_COMMENT }),
      }).slice(0, 2),
    ];

    // When
    const compacted = compactPreviousTurns({ messages });

    // Then
    expect(compacted).toEqual(messages);
  });

  test("laisse intact un résultat sous le seuil", () => {
    // Given
    const messages = [
      user("Quels sont les chantiers en retard en Bretagne ?"),
      ...toolTurn({
        toolName: "get_chantiers",
        value: chantiers({ commentaire: "Deux postes restent vacants." }),
      }),
      user("Lequel a le plus grand retard ?"),
    ];

    // When
    const compacted = compactPreviousTurns({ messages });

    // Then
    expect(compacted).toEqual(messages);
  });

  test("laisse intact le résultat volumineux d'un outil sans règle d'abrègement", () => {
    // Given
    const messages = [
      user("Quel est le taux d'avancement de chaque département ?"),
      ...toolTurn({
        toolName: "get_taux_avancement_territoire",
        value: chantiers({ commentaire: LONG_COMMENT }),
      }),
      user("Et en 2024 ?"),
    ];

    // When
    const compacted = compactPreviousTurns({ messages });

    // Then
    expect(compacted).toEqual(messages);
  });

  test("garde un commentaire court dans un résultat volumineux", () => {
    // Given
    const liste = chantiers({ commentaire: LONG_COMMENT });
    const [bretagne] = liste.resultats;
    const value = {
      ...liste,
      resultats: [
        {
          ...bretagne,
          chantiers: [
            chantier({ id: "CH-005", commentaire: "Deux postes vacants." }),
            ...bretagne.chantiers,
          ],
        },
      ],
    };
    const messages = [
      user("Quels sont les chantiers en retard en Bretagne ?"),
      ...toolTurn({ toolName: "get_chantiers", value }),
      user("Lequel a le plus grand retard ?"),
    ];

    // When
    const compacted = compactPreviousTurns({ messages });

    // Then
    expect(JSON.stringify(toolValues(compacted))).toContain(
      '"commentaire":"Deux postes vacants."',
    );
  });
});
