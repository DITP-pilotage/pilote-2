import { mock, MockProxy } from "vitest-mock-extended";
import { NouveauteRepository } from "@/server/parametrage-nouveautes/domain/ports/NouveauteRepository";
import { Nouveaute } from "@/server/parametrage-nouveautes/domain/Nouveaute";
import { RecupererDerniereVersionAlbertUseCase } from "@/server/parametrage-nouveautes/usecases/RecupererDerniereVersionAlbertUseCase";

const nouveaute = ({
  version,
  versionAlbert,
}: {
  version: string;
  versionAlbert: string | null;
}) =>
  Nouveaute.creerNouveaute({
    contenu: "Contenu",
    version,
    date: "2026-12-02",
    versionAlbert,
  });

describe("RecupererDerniereVersionAlbertUseCase", () => {
  let useCase: RecupererDerniereVersionAlbertUseCase;
  let nouveauteRepository: MockProxy<NouveauteRepository>;

  beforeEach(() => {
    nouveauteRepository = mock<NouveauteRepository>();
    useCase = new RecupererDerniereVersionAlbertUseCase({
      nouveauteRepository,
    });
  });

  it("Doit renvoyer la version Albert de la nouveauté la plus récente qui en a une", async () => {
    // Given
    nouveauteRepository.listerNouveautes.mockResolvedValue([
      nouveaute({ version: "1.0.3", versionAlbert: null }),
      nouveaute({ version: "1.0.2", versionAlbert: "0.5.0" }),
      nouveaute({ version: "1.0.1", versionAlbert: "0.4.0" }),
    ]);

    // When
    const version = await useCase.execute();

    // Then
    expect(version).toBe("0.5.0");
  });

  it("Doit renvoyer null si aucune nouveauté n'a de version Albert", async () => {
    // Given
    nouveauteRepository.listerNouveautes.mockResolvedValue([
      nouveaute({ version: "1.0.0", versionAlbert: null }),
    ]);

    // When
    const version = await useCase.execute();

    // Then
    expect(version).toBeNull();
  });
});
