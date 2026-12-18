import { $Enums } from "@prisma/client";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { PrismaMesureSondeRepository } from "@/server/albert/infrastructure/PrismaMesureSondeRepository";
import { IsAlbertPerturbeQuery } from "@/server/albert/queries/IsAlbertPerturbeQuery";

const { NORMAL, PERTURBE } = $Enums.sonde_albert_status;
const NOW = new Date("2026-12-14T14:00:00Z");

describe("IsAlbertPerturbeQuery", () => {
  let query: IsAlbertPerturbeQuery;

  beforeEach(() => {
    query = new IsAlbertPerturbeQuery({
      mesureSondeRepository: new PrismaMesureSondeRepository({
        prisma: new PrismaPilote(),
      }),
    });
  });

  it.each([
    {
      cas: "est vrai quand la dernière mesure est à l'état perturbé",
      createdAt: "2026-12-14T13:30:00Z",
      status: PERTURBE,
      expected: true,
    },
    {
      cas: "est faux à l'état normal",
      createdAt: "2026-12-14T13:30:00Z",
      status: NORMAL,
      expected: false,
    },
    {
      cas: "est faux quand la dernière mesure date de deux heures",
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
          createdAt,
          status,
          expected,
        }: {
          createdAt: string;
          status: $Enums.sonde_albert_status;
          expected: boolean;
        },
      ) => {
        // Given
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
