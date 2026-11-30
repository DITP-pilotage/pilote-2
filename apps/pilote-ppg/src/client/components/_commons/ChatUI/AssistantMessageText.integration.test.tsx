import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AssistantMessageText } from "@/components/_commons/ChatUI/AssistantMessageText";
import { ChantierLinksProvider } from "@/components/_commons/ChatUI/ChantierLinksContext";

const renderTexte = (text: string, { streaming = false } = {}) =>
  render(
    <ChantierLinksProvider
      options={{ buildUrl: (chantierId) => `/chantier/${chantierId}` }}
    >
      <AssistantMessageText streaming={streaming} text={text} />
    </ChantierLinksProvider>,
  );

describe("AssistantMessageText", () => {
  test("rend un <br> écrit par le modèle comme un retour à la ligne, y compris dans un tableau", () => {
    // When
    const { container } = renderTexte(
      "| Indicateurs |\n|---|\n| IND-418 : 65 %<br>IND-420 : 59 %<br/>IND-417 : 2 060 |",
    );

    // Then
    expect(container.querySelectorAll("td br")).toHaveLength(2);
    expect(container).not.toHaveTextContent("<br");
  });

  test("pendant l'écriture, tient la place d'une personne dont la référence n'est pas terminée", () => {
    // When
    const { container } = renderTexte(
      "Le chantier est piloté par @[personne:0b3c1f2e-8a4d",
      { streaming: true },
    );

    // Then
    expect(container).toHaveTextContent("Le chantier est piloté par …");
    expect(container.querySelector('[aria-busy="true"]')).toHaveTextContent(
      "…",
    );
  });

  test("tient cette place dans la cellule d'un tableau, où le modèle échappe les crochets", () => {
    // When
    const { container } = renderTexte(
      "| Chantier | Pilote |\n|---|---|\n| Déployer la fibre | @\\[personne:0b3c1f2e",
      { streaming: true },
    );

    // Then
    expect(container.querySelector('td [aria-busy="true"]')).toHaveTextContent(
      "…",
    );
    expect(container).not.toHaveTextContent("personne:");
  });

  test("retire d'une réponse interrompue la référence restée inachevée", () => {
    // When
    const { container } = renderTexte(
      "Le chantier est piloté par @[personne:0b3c1f2e-8a4d",
    );

    // Then
    expect(container).toHaveTextContent(/^Le chantier est piloté par$/);
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();
  });

  test("n'interprète pas les autres balises", () => {
    // When
    const { container } = renderTexte("Texte <b>gras</b>");

    // Then
    expect(container.querySelector("b")).toBeNull();
  });
});
