import { describe, expect, test } from "vitest";
import {
  formatPerson,
  isOnlyPersonReference,
  personIdsIn,
  personReference,
  replacePersonReferences,
  replaceUnfinishedPersonReference,
} from "@/shared/personne/personReference";

const ID = "0b3c1f2e-8a4d-4c6b-9e1f-2a3b4c5d6e7f";

const jeanne = {
  id: ID,
  prenom: "Jeanne",
  nom: "Martin",
  email: "jeanne.martin@modernisation.gouv.fr",
  service: null,
  fonction: null,
  estDesactive: false,
};

describe("personReference", () => {
  test("construit la référence citée par Albert", () => {
    expect(personReference(ID)).toBe(`@[personne:${ID}]`);
  });
});

describe("replacePersonReferences", () => {
  test("remplace chaque référence par son libellé", () => {
    expect(
      replacePersonReferences(
        `Par @[personne:${ID}] et @[personne:${ID}].`,
        () => "Jeanne Martin",
      ),
    ).toBe("Par Jeanne Martin et Jeanne Martin.");
  });

  test("reconnaît un id écrit en majuscules avec des tirets Unicode et le normalise", () => {
    const ids: string[] = [];
    replacePersonReferences(
      `@[personne:${ID.toUpperCase().replaceAll("-", "‑")}]`,
      (id) => {
        ids.push(id);
        return "";
      },
    );
    expect(ids).toEqual([ID]);
  });

  test("reconnaît une référence aux crochets échappés, comme Albert l'écrit dans un tableau markdown", () => {
    expect(
      replacePersonReferences(
        `| @\\[personne:${ID}] | @\\[personne:${ID}\\] |`,
        () => "Jeanne Martin",
      ),
    ).toBe("| Jeanne Martin | Jeanne Martin |");
  });

  test("laisse intact un texte qui ressemble à une référence sans en être une", () => {
    const texte = `@[personne:123] [personne:${ID}] {{ personne("${ID}") }} @[chantier:${ID}]`;
    expect(replacePersonReferences(texte, () => "X")).toBe(texte);
  });
});

describe("personIdsIn", () => {
  test("renvoie une fois chaque personne référencée, dans l'ordre du texte", () => {
    // Given
    const autre = "9f8e7d6c-5b4a-4321-8fed-cba987654321";
    const texte = `{"auteur":"@[personne:${ID}]","directeurs_projet":["@[personne:${autre}]","@[personne:${ID.toUpperCase()}]"]}`;

    // When / Then
    expect(personIdsIn(texte)).toEqual([ID, autre]);
  });

  test("ne renvoie rien pour un texte sans référence", () => {
    expect(personIdsIn('{"taux_avancement":42}')).toEqual([]);
  });
});

describe("replaceUnfinishedPersonReference", () => {
  test.each([
    ["à peine ouverte", "piloté par @["],
    ["au milieu de son préfixe", "piloté par @[perso"],
    ["au milieu de l'identifiant", "piloté par @[personne:0b3c1f2e-8a4d"],
    ["à laquelle il ne manque que le crochet", `piloté par @[personne:${ID}`],
    ["aux crochets échappés d'un tableau", `piloté par @\\[personne:${ID}\\`],
    ["écrite en code", "piloté par `@[personne:0b3c"],
    [
      "en majuscules avec un tiret Unicode",
      "piloté par @[PERSONNE:0B3C1F2E‑8A",
    ],
  ])("remplace une référence %s en fin de texte", (_cas, texte) => {
    expect(replaceUnfinishedPersonReference(texte, "…")).toBe("piloté par …");
  });

  test.each([
    ["une référence complète", `piloté par @[personne:${ID}]`],
    ["une arobase seule", "écrire à jeanne@"],
    ["une autre référence", "voir @[chantier"],
    [
      "une référence inachevée suivie de texte",
      "piloté par @[personne:0b3c et son équipe",
    ],
  ])("laisse intact un texte qui finit par %s", (_cas, texte) => {
    expect(replaceUnfinishedPersonReference(texte, "…")).toBe(texte);
  });
});

describe("isOnlyPersonReference", () => {
  test("renvoie l'id d'un texte qui n'est qu'une référence", () => {
    expect(isOnlyPersonReference(` @[personne:${ID}] `)).toBe(ID);
  });

  test("renvoie null pour un texte qui contient autre chose", () => {
    expect(isOnlyPersonReference(`voir @[personne:${ID}]`)).toBeNull();
  });
});

describe("formatPerson", () => {
  test("écrit le prénom et le nom", () => {
    expect(formatPerson(jeanne)).toBe("Jeanne Martin");
  });

  test("signale un compte désactivé", () => {
    expect(formatPerson({ ...jeanne, estDesactive: true })).toBe(
      "Jeanne Martin (désactivé)",
    );
  });

  test("écrit « une personne » pour une personne inconnue", () => {
    expect(formatPerson(null)).toBe("une personne");
    expect(formatPerson(undefined)).toBe("une personne");
  });
});
