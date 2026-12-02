import { trouverVersionAlbertPrecedente } from "@/components/PagePanelAdministrateur/PagePanelAdministrateurNouveaute/useEditionNouveaute";

// De la plus récente à la plus ancienne, comme la liste renvoyée par l'API.
const nouveautes = [
  { id: "1.0.4", versionAlbert: null },
  { id: "1.0.3", versionAlbert: "0.5.0" },
  { id: "1.0.2", versionAlbert: null },
  { id: "1.0.1", versionAlbert: "0.4.0" },
];

describe("trouverVersionAlbertPrecedente", () => {
  it("Doit reprendre la dernière version Albert renseignée pour une création", () => {
    expect(
      trouverVersionAlbertPrecedente({ nouveautes, nouveauteId: null }),
    ).toBe("0.5.0");
  });

  it("Doit ignorer la nouveauté éditée et les plus récentes", () => {
    expect(
      trouverVersionAlbertPrecedente({ nouveautes, nouveauteId: "1.0.3" }),
    ).toBe("0.4.0");
  });

  it("Doit renvoyer null sans version Albert plus ancienne", () => {
    expect(
      trouverVersionAlbertPrecedente({ nouveautes, nouveauteId: "1.0.1" }),
    ).toBeNull();
  });
});
