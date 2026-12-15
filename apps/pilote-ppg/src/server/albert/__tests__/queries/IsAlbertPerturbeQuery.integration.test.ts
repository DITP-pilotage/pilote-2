import { $Enums } from "@prisma/client";
import { mock, type MockProxy } from "vitest-mock-extended";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { PrismaMesureSondeRepository } from "@/server/albert/infrastructure/PrismaMesureSondeRepository";
import { IsAlbertPerturbeQuery } from "@/server/albert/queries/IsAlbertPerturbeQuery";
import type { VariableContenuDisponibleEnv } from "@/server/gestion-contenu/domain/VariableContenuDisponible";
import type { RecupererToutesLesVariablesContenuUseCase } from "@/server/gestion-contenu/usecases/RecupererToutesLesVariablesContenuUseCase";

const { NORMAL, PERTURBE } = $Enums.sonde_albert_status;
const NOW = new Date("2026-12-14T14:00:00Z");

describe("IsAlbertPerturbeQuery", () => {
  let recupererToutesLesVariablesContenuUseCase: MockProxy<RecupererToutesLesVariablesContenuUseCase>;
  let query: IsAlbertPerturbeQuery;

  beforeEach(() => {
    recupererToutesLesVariablesContenuUseCase =
      mock<RecupererToutesLesVariablesContenuUseCase>();
    recupererToutesLesVariablesContenuUseCase.run.mockResolvedValue({
      NEXT_PUBLIC_FF_BANDEAU_ALBERT_PERTURBE: true,
    } as VariableContenuDisponibleEnv);
    query = new IsAlbertPerturbeQuery({
      mesureSondeRepository: new PrismaMesureSondeRepository({
        prisma: new PrismaPilote(),
      }),
      recupererToutesLesVariablesContenuUseCase,
    });
  });

  it.each([
    {
      cas: "est vrai quand Albert est perturbé et l'interrupteur allumé",
      enabled: true,
      createdAt: "2026-12-14T13:30:00Z",
      status: PERTURBE,
      expected: true,
    },
    {
      cas: "est faux quand l'interrupteur est éteint",
      enabled: false,
      createdAt: "2026-12-14T13:30:00Z",
      status: PERTURBE,
      expected: false,
    },
    {
      cas: "est faux à l'état normal",
      enabled: true,
      createdAt: "2026-12-14T13:30:00Z",
      status: NORMAL,
      expected: false,
    },
    {
      cas: "est faux quand la dernière mesure date de deux heures",
      enabled: true,
      createdAt: "2026-12-14T12:00:00Z",
      status: PERTURBE,
      expected: false,
    },
  ])(
    "$cas",
    createIntegrationTest(
      async (
        _tx,
        {
          enabled,
          createdAt,
          status,
          expected,
        }: {
          enabled: boolean;
          createdAt: string;
          status: $Enums.sonde_albert_status;
          expected: boolean;
        },
      ) => {
        // Given
        recupererToutesLesVariablesContenuUseCase.run.mockResolvedValue({
          NEXT_PUBLIC_FF_BANDEAU_ALBERT_PERTURBE: enabled,
        } as VariableContenuDisponibleEnv);
        await fixtures.mesureSondeAlbert({
          created_at: new Date(createdAt),
          status,
        });

        // When
        const result = await query.run({ now: NOW });

        // Then
        expect(result).toEqual(expected);
      },
    ),
  );

  it(
    "est faux sans mesure",
    createIntegrationTest(async () => {
      // When
      const result = await query.run({ now: NOW });

      // Then
      expect(result).toEqual(false);
    }),
  );
});
