import pg from "pg";

import { poolAvecParseursPrets } from "@/server/framework/persistence/adapter";

describe("poolAvecParseursPrets", () => {
  it("retente l'enregistrement des parseurs quand la première connexion a échoué", async () => {
    // Given
    const pool = new pg.Pool({
      connectionString: "postgres://localhost/inutilisee",
    });
    const query = vi
      .spyOn(pool, "query")
      .mockImplementationOnce(async () => {
        throw new Error("Connection terminated due to connection timeout");
      })
      .mockImplementation(async () => ({ rows: [] }));
    const poolPret = poolAvecParseursPrets(pool);
    await expect(poolPret.query("select 1")).rejects.toThrow(
      "Connection terminated due to connection timeout",
    );

    // When
    const resultat = await poolPret.query("select 1");

    // Then
    expect(resultat).toEqual({ rows: [] });
    expect(query).toHaveBeenCalledTimes(3);
  });
});
