import { QueryClient } from "@tanstack/react-query";
import { textWithCachedPersons } from "@/components/_commons/ChatUI/persons/textWithCachedPersons";
import { personQueryKey } from "@/components/_commons/ChatUI/persons/usePerson";
import { personReference } from "@/shared/personne/personReference";

const ID = "0b3c1f2e-8a4d-4c6b-9e1f-2a3b4c5d6e7f";

const queryClientAvecJeanne = () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(personQueryKey(ID), {
    id: ID,
    prenom: "Jeanne",
    nom: "Martin",
    email: "jeanne.martin@modernisation.gouv.fr",
    service: null,
    fonction: null,
    estDesactive: false,
  });
  return queryClient;
};

describe("textWithCachedPersons", () => {
  test("écrit le nom des personnes affichées à la place de leur référence", () => {
    expect(
      textWithCachedPersons({
        text: `Le chantier est piloté par ${personReference(ID)}.`,
        queryClient: queryClientAvecJeanne(),
      }),
    ).toBe("Le chantier est piloté par Jeanne Martin.");
  });

  test("retire la référence restée inachevée d'une réponse interrompue", () => {
    expect(
      textWithCachedPersons({
        text: `Rédigé par ${personReference(ID)}, piloté par @[personne:1c4d2f3e-9b5e`,
        queryClient: queryClientAvecJeanne(),
      }),
    ).toBe("Rédigé par Jeanne Martin, piloté par ");
  });
});
