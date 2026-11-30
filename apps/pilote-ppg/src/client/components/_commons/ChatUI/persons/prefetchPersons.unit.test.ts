import { QueryClient } from "@tanstack/react-query";
import type { PiloteUIMessage } from "@/server/albert/PiloteUIMessage";
import {
  personIdsOfToolResult,
  prefetchPersons,
} from "@/components/_commons/ChatUI/persons/prefetchPersons";
import {
  personQueryOptions,
  readCachedPerson,
} from "@/components/_commons/ChatUI/persons/usePerson";
import {
  personReference,
  type ResolvedPerson,
} from "@/shared/personne/personReference";

const DIRECTRICE_ID = "0b3c1f2e-8a4d-4c6b-9e1f-2a3b4c5d6e7f";
const AUTEUR_ID = "3e6f4b5a-1d7a-4f9e-8b4c-5d6e7f8091a2";
const RESPONSABLE_ID = "1c4d2f3e-9b5e-4d7c-8f2a-3b4c5d6e7f80";

type Part = PiloteUIMessage["parts"][number];

// Seuls les champs lus par le préchargement comptent : le résultat complet de
// chaque outil alourdirait le test sans rien vérifier de plus.
const resultatOutil = ({
  toolCallId,
  output,
  state = "output-available",
}: {
  toolCallId: string;
  output?: unknown;
  state?: string;
}) =>
  ({
    type: "tool-get_chantiers",
    toolCallId,
    state,
    input: {},
    output,
  }) as Part;

const personne = (id: string): ResolvedPerson => ({
  id,
  prenom: "Jeanne",
  nom: "Martin",
  email: "jeanne.martin@modernisation.gouv.fr",
  service: null,
  fonction: null,
  estDesactive: false,
});

describe("personIdsOfToolResult", () => {
  test("renvoie les personnes référencées dans le résultat, où qu'elles soient", () => {
    // Given
    const output = {
      resultats: [
        {
          chantiers: [
            {
              directeurs_projet: [personReference(DIRECTRICE_ID)],
              synthese: { auteur: personReference(AUTEUR_ID) },
            },
            { directeurs_projet: [personReference(DIRECTRICE_ID)] },
          ],
        },
      ],
    };

    // When / Then
    expect(personIdsOfToolResult({ output })).toEqual([
      DIRECTRICE_ID,
      AUTEUR_ID,
    ]);
  });

  test("renvoie les personnes annoncées par un encart en cours de rédaction", () => {
    // Given
    const output = {
      type: "synthese",
      markdown: "",
      termine: false,
      personnes: [DIRECTRICE_ID, AUTEUR_ID],
    };

    // When / Then
    expect(personIdsOfToolResult({ output })).toEqual([
      DIRECTRICE_ID,
      AUTEUR_ID,
    ]);
  });

  test("s'en tient à 100 personnes, la taille d'une requête", () => {
    // Given
    const ids = Array.from(
      { length: 130 },
      (_, index) =>
        `0b3c1f2e-8a4d-4c6b-9e1f-${String(index).padStart(12, "0")}`,
    );

    // When / Then
    expect(
      personIdsOfToolResult({ output: ids.map(personReference) }),
    ).toHaveLength(100);
  });

  test("ne renvoie rien pour un résultat sans personne", () => {
    expect(personIdsOfToolResult({ output: { taux: 42 } })).toEqual([]);
    expect(personIdsOfToolResult({ output: undefined })).toEqual([]);
  });
});

describe("prefetchPersons", () => {
  test("demande les personnes de chaque résultat d'outil une seule fois, d'un rendu à l'autre", () => {
    // Given
    const prefetch = vi.fn();
    const readToolCallIds = new Set<string>();
    const parts = [
      { type: "text", text: "Je regarde." } as Part,
      resultatOutil({
        toolCallId: "appel-1",
        output: { auteur: personReference(AUTEUR_ID) },
      }),
    ];

    // When
    prefetchPersons({ parts, readToolCallIds, prefetch });
    prefetchPersons({
      parts: [
        ...parts,
        resultatOutil({
          toolCallId: "appel-2",
          output: { responsables: [personReference(RESPONSABLE_ID)] },
        }),
      ],
      readToolCallIds,
      prefetch,
    });

    // Then
    expect(prefetch.mock.calls.map(([id]) => id)).toEqual([
      AUTEUR_ID,
      RESPONSABLE_ID,
    ]);
  });

  test("attend le résultat d'un outil encore en cours", () => {
    // Given
    const prefetch = vi.fn();
    const readToolCallIds = new Set<string>();

    // When
    prefetchPersons({
      parts: [
        resultatOutil({ toolCallId: "appel-1", state: "input-available" }),
      ],
      readToolCallIds,
      prefetch,
    });
    prefetchPersons({
      parts: [
        resultatOutil({
          toolCallId: "appel-1",
          output: { auteur: personReference(AUTEUR_ID) },
        }),
      ],
      readToolCallIds,
      prefetch,
    });

    // Then
    expect(prefetch.mock.calls.map(([id]) => id)).toEqual([AUTEUR_ID]);
  });

  test("résout en une requête les personnes d'un résultat, disponibles ensuite sans appel", async () => {
    // Given
    const queryClient = new QueryClient();
    const resolve = vi.fn(async (ids: string[]) => ids.map(personne));
    const prefetches: Promise<void>[] = [];

    // When
    prefetchPersons({
      parts: [
        resultatOutil({
          toolCallId: "appel-1",
          output: {
            directeurs_projet: [personReference(DIRECTRICE_ID)],
            auteur: personReference(AUTEUR_ID),
            responsables_locaux: [personReference(RESPONSABLE_ID)],
          },
        }),
      ],
      readToolCallIds: new Set(),
      prefetch: (id) =>
        prefetches.push(
          queryClient.prefetchQuery(
            personQueryOptions({ id, queryClient, resolve }),
          ),
        ),
    });
    await Promise.all(prefetches);

    // Then
    expect(resolve.mock.calls.map(([ids]) => ids)).toEqual([
      [DIRECTRICE_ID, AUTEUR_ID, RESPONSABLE_ID],
    ]);
    expect(readCachedPerson(queryClient, AUTEUR_ID)).toEqual(
      personne(AUTEUR_ID),
    );
  });
});
