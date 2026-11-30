import { describe, expect, test } from "vitest";
import {
  findByExactNameOrId,
  resolveTerritoiresByName,
} from "@/server/albert/tools/exactNameSearch";
import type { TerritoireIdentiteResult } from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";

const territoire = (code: string, nom: string): TerritoireIdentiteResult => ({
  code,
  nom,
  maille: code.startsWith("REG")
    ? "REG"
    : code.startsWith("NAT")
      ? "NAT"
      : "DEPT",
  code_parent: null,
});

const TERRITOIRES = [
  territoire("NAT-FR", "France"),
  territoire("REG-28", "Normandie"),
  territoire("REG-52", "Pays de la Loire"),
  territoire("REG-53", "Bretagne"),
  territoire("REG-84", "Auvergne-Rhône-Alpes"),
  territoire("REG-93", "Provence - Alpes - Côte d'Azur"),
  territoire("REG-04", "La Réunion"),
  territoire("DEPT-974", "La Réunion"),
  territoire("DEPT-22", "Côtes-d'Armor"),
  territoire("DEPT-33", "Gironde"),
  territoire("DEPT-35", "Ille-et-Vilaine"),
  territoire("DEPT-36", "Indre"),
  territoire("DEPT-37", "Indre-et-Loire"),
  territoire("DEPT-42", "Loire"),
  territoire("DEPT-59", "Nord"),
  territoire("DEPT-62", "Pas-de-Calais"),
  territoire("DEPT-69", "Rhône"),
];

const codes = (query: string) =>
  resolveTerritoiresByName({ query, territoires: TERRITOIRES })?.map(
    ({ code }) => code,
  ) ?? null;

describe("resolveTerritoiresByName", () => {
  test("résout un nom du référentiel, à la casse, aux accents et à l'article près", () => {
    expect(
      [
        "la Normandie",
        "Gironde",
        "BRETAGNE",
        "en Bretagne",
        "la région Bretagne",
        "le département du Nord",
        "cotes d'armor",
        "Provence-Alpes-Côte d'Azur",
        "Pays de la Loire",
        "la Loire",
        "France",
      ].map(codes),
    ).toEqual([
      ["REG-28"],
      ["DEPT-33"],
      ["REG-53"],
      ["REG-53"],
      ["REG-53"],
      ["DEPT-59"],
      ["DEPT-22"],
      ["REG-93"],
      ["REG-52"],
      ["DEPT-42"],
      ["NAT-FR"],
    ]);
  });

  test("résout plusieurs noms séparés, dans l'ordre de la demande", () => {
    expect(
      [
        "Nord, Gironde",
        "le Nord et la Gironde",
        "la Bretagne avec la Normandie",
        "l'Indre et la Loire",
        "Indre-et-Loire",
        "Ille et Vilaine",
      ].map(codes),
    ).toEqual([
      ["DEPT-59", "DEPT-33"],
      ["DEPT-59", "DEPT-33"],
      ["REG-53", "REG-28"],
      ["DEPT-36", "DEPT-42"],
      ["DEPT-37"],
      ["DEPT-35"],
    ]);
  });

  test("laisse au sous-agent ce qui n'est pas un nom du référentiel", () => {
    expect(
      [
        "les Bretons",
        "l'ancienne région Aquitaine",
        "l'Ouest",
        "les départements bretons",
        "les départements de Bretagne",
        "la Bretagne et ses départements",
        "Nord-Pas-de-Calais",
        "Rhône-Alpes",
        "la France entière",
        "le 75",
        "la Réunion",
        "Bretagne, Bretagne",
        "",
      ].map(codes),
    ).toEqual(Array.from({ length: 13 }, () => null));
  });
});

describe("findByExactNameOrId", () => {
  const CHANTIERS = [
    { id: "CH-005", nom: "Réduire les délais de passage aux urgences" },
    { id: "CH-006", nom: "Développer la prévention en santé" },
    { id: "CH-007", nom: "Développer la prévention en santé" },
  ];

  test("trouve une entrée par son identifiant ou son nom exact", () => {
    expect(
      ["ch-005", "réduire les délais de passage aux urgences"].map(
        (query) => findByExactNameOrId({ query, items: CHANTIERS })?.id,
      ),
    ).toEqual(["CH-005", "CH-005"]);
  });

  test("ne tranche ni un thème, ni un nom porté par deux entrées", () => {
    expect(
      ["les urgences", "Développer la prévention en santé"].map((query) =>
        findByExactNameOrId({ query, items: CHANTIERS }),
      ),
    ).toEqual([null, null]);
  });
});
