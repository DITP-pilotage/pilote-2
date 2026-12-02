import { mock, MockProxy } from "vitest-mock-extended";
import { DonneeIndicateurBuilder } from "@/server/chantiers/app/builder/DonneeIndicateurBuilder";
import { IndicateurRepository } from "@/server/chantiers/domain/ports/IndicateurRepository";
import { ListerDonneesIndicateurParIndicIdUseCase } from "@/server/chantiers/usecases/ListerDonneesIndicateurParIndicIdUseCase";

describe("ListerDonneesIndicateurParIndicIdUseCase", () => {
  let listerDonneesIndicateurParIndicIdUseCase: ListerDonneesIndicateurParIndicIdUseCase;
  let indicateurRepository: MockProxy<IndicateurRepository>;

  beforeEach(() => {
    indicateurRepository = mock<IndicateurRepository>();
    listerDonneesIndicateurParIndicIdUseCase =
      new ListerDonneesIndicateurParIndicIdUseCase({ indicateurRepository });
  });

  it("doit lister les données de l'indicateur demandé sur le jalon demandé", async () => {
    // Given
    const indicId = "IND-001";
    const jalon = 2024;
    const donneeIndicateur1 = new DonneeIndicateurBuilder()
      .withIndicId(indicId)
      .withMaille("DEPT")
      .withCodeInsee("02")
      .withZoneId("D02")
      .withValeurAvancement(27.8)
      .withDateValeurAvancement(new Date("2024-06-12"))
      .withValeurCible(30.1)
      .withDateValeurCible(new Date("2024-12-31"))
      .withTauxAvancement(31.1)
      .build();
    const donneeIndicateur2 = new DonneeIndicateurBuilder()
      .withIndicId(indicId)
      .withMaille("REG")
      .withCodeInsee("01")
      .withZoneId("R01")
      .withValeurAvancement(28.8)
      .withDateValeurAvancement(new Date("2024-06-12"))
      .withValeurCible(40.1)
      .withDateValeurCible(new Date("2024-12-31"))
      .withTauxAvancement(41.1)
      .build();

    indicateurRepository.listerParIndicId.mockResolvedValue([
      donneeIndicateur1,
      donneeIndicateur2,
    ]);

    // When
    const listeDonneesIndicateurs =
      await listerDonneesIndicateurParIndicIdUseCase.run({ indicId, jalon });

    // Then
    expect(indicateurRepository.listerParIndicId).toHaveBeenCalledWith({
      indicId,
      jalon,
    });
    expect(listeDonneesIndicateurs).toEqual([
      donneeIndicateur1,
      donneeIndicateur2,
    ]);
  });
});
