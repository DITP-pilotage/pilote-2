import { $Enums } from "@prisma/client";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { GetChantiersQuery } from "@/server/chantiers/query/GetChantiersQuery";

describe("GetChantiersQuery — plusieurs territoires", () => {
  let query: GetChantiersQuery;

  beforeEach(() => {
    query = new GetChantiersQuery({ prisma: new PrismaPilote() });
  });

  const semerChantier = async () => {
    const chantier = await fixtures.chantierIdentite({
      nom: "Chantier suivi",
      axe: "Axe 1",
      ppg: "PPG 1",
      ministeres_acronymes: ["MIN-01"],
      statut: "PUBLIE",
    });
    await fixtures.chantierTerritoire({
      id: chantier.id,
      territoire_code: "REG-53",
      code_insee: "53",
      maille: "REG",
      zone_id: "REG-53",
      est_applicable: true,
    });
    await fixtures.chantierTerritoire({
      id: chantier.id,
      territoire_code: "DEPT-29",
      code_insee: "29",
      maille: "DEPT",
      zone_id: "DEPT-29",
      est_applicable: true,
    });
    return chantier;
  };

  it(
    "renvoie un résultat par territoire, dans l'ordre des codes demandés",
    createIntegrationTest(async () => {
      // Given
      const chantier = await semerChantier();

      // When
      const resultats = await query.execute({
        territoireCodes: ["DEPT-29", "REG-53"],
        jalon: 2025,
        jalonParDefaut: 2025,
        chantierIds: [chantier.id],
      });

      // Then
      expect(
        resultats.map((resultat) => ({
          territoire_code: resultat.territoire_code,
          chantiers: resultat.chantiers.map((chantier) => chantier.chantier.id),
        })),
      ).toEqual([
        { territoire_code: "DEPT-29", chantiers: [chantier.id] },
        { territoire_code: "REG-53", chantiers: [chantier.id] },
      ]);
    }),
  );

  it(
    "renvoie un territoire sans chantier avec une liste vide",
    createIntegrationTest(async () => {
      // Given
      const chantier = await semerChantier();

      // When
      const resultats = await query.execute({
        territoireCodes: ["REG-53", "DEPT-35"],
        jalon: 2025,
        jalonParDefaut: 2025,
        chantierIds: [chantier.id],
      });

      // Then
      expect(
        resultats.map((resultat) => ({
          territoire_code: resultat.territoire_code,
          chantiers: resultat.chantiers.length,
        })),
      ).toEqual([
        { territoire_code: "REG-53", chantiers: 1 },
        { territoire_code: "DEPT-35", chantiers: 0 },
      ]);
    }),
  );

  it(
    "refuse un code de territoire inconnu",
    createIntegrationTest(async () => {
      // When / Then
      await expect(
        query.execute({
          territoireCodes: ["REG-53", "REG-999"],
          jalon: 2025,
          jalonParDefaut: 2025,
        }),
      ).rejects.toThrow("Territoires inconnus : REG-999");
    }),
  );
});

describe("GetChantiersQuery — synthèse des résultats", () => {
  let query: GetChantiersQuery;

  beforeEach(() => {
    query = new GetChantiersQuery({ prisma: new PrismaPilote() });
  });

  const semerChantierEnBretagne = async () => {
    const chantier = await fixtures.chantierIdentite({
      ministeres_acronymes: ["MIN-01"],
      statut: "PUBLIE",
    });
    await fixtures.chantierTerritoire({
      id: chantier.id,
      territoire_code: "REG-53",
      code_insee: "53",
      maille: "REG",
      zone_id: "REG-53",
      est_applicable: true,
    });
    return chantier;
  };

  const territoireBretagne = {
    territoire_code: "REG-53",
    maille: "REG",
    code_insee: "53",
  };

  it(
    "lit la dernière synthèse publiée, pas un brouillon plus récent",
    createIntegrationTest(async () => {
      // Given
      const chantier = await semerChantierEnBretagne();
      await fixtures.syntheseDesResultats({
        chantier_id: chantier.id,
        ...territoireBretagne,
        statut: $Enums.statut_publication.PUBLIE,
        commentaire: "Synthèse publiée",
        meteo: "NUAGE",
        date_modification: new Date("2026-01-01"),
      });
      // Un brouillon enregistré sans météo porte NON_RENSEIGNEE
      await fixtures.syntheseDesResultats({
        chantier_id: chantier.id,
        ...territoireBretagne,
        statut: $Enums.statut_publication.BROUILLON,
        commentaire: "Brouillon",
        meteo: "NON_RENSEIGNEE",
        date_modification: new Date("2026-02-01"),
      });

      // When
      const [resultat] = await query.execute({
        territoireCodes: ["REG-53"],
        jalon: 2026,
        jalonParDefaut: 2026,
        chantierIds: [chantier.id],
      });

      // Then
      expect(
        resultat.chantiers.map(({ synthese }) => ({
          commentaire: synthese?.commentaire,
          meteo: synthese?.meteo,
        })),
      ).toEqual([{ commentaire: "Synthèse publiée", meteo: "NUAGE" }]);
    }),
  );

  it(
    "ne renvoie pas de synthèse quand le chantier n'a qu'un brouillon",
    createIntegrationTest(async () => {
      // Given
      const chantier = await semerChantierEnBretagne();
      await fixtures.syntheseDesResultats({
        chantier_id: chantier.id,
        ...territoireBretagne,
        statut: $Enums.statut_publication.BROUILLON,
        commentaire: "Brouillon",
      });

      // When
      const [resultat] = await query.execute({
        territoireCodes: ["REG-53"],
        jalon: 2026,
        jalonParDefaut: 2026,
        chantierIds: [chantier.id],
      });

      // Then
      expect(resultat.chantiers.map(({ synthese }) => synthese)).toEqual([
        null,
      ]);
    }),
  );
});

describe("GetChantiersQuery — tendance", () => {
  let query: GetChantiersQuery;

  beforeEach(() => {
    query = new GetChantiersQuery({ prisma: new PrismaPilote() });
  });

  const semerChantierAvecTendances = async (
    tendances: Record<number, $Enums.type_tendance>,
  ) => {
    const chantier = await fixtures.chantierIdentite({
      ministeres_acronymes: ["MIN-01"],
      statut: "PUBLIE",
    });
    await fixtures.chantierTerritoire({
      id: chantier.id,
      territoire_code: "REG-53",
      code_insee: "53",
      maille: "REG",
      zone_id: "REG-53",
      est_applicable: true,
    });
    for (const [jalon, tendance] of Object.entries(tendances)) {
      await fixtures.chantierTerritoireJalon({
        id: chantier.id,
        territoire_code: "REG-53",
        code_insee: "53",
        maille: "REG",
        zone_id: "REG-53",
        jalon: Number(jalon),
        tendance,
      });
    }
    return chantier;
  };

  it(
    "renvoie la tendance du jalon par défaut quel que soit le jalon demandé",
    createIntegrationTest(async () => {
      // Given
      const chantier = await semerChantierAvecTendances({
        2025: "BAISSE",
        2026: "HAUSSE",
      });

      // When
      const [resultat] = await query.execute({
        territoireCodes: ["REG-53"],
        jalon: 2025,
        jalonParDefaut: 2026,
        chantierIds: [chantier.id],
      });

      // Then
      expect(resultat.chantiers.map(({ tendance }) => tendance)).toEqual([
        "HAUSSE",
      ]);
    }),
  );

  it(
    "filtre sur la tendance du jalon par défaut",
    createIntegrationTest(async () => {
      // Given
      const chantierEnHausse = await semerChantierAvecTendances({
        2025: "BAISSE",
        2026: "HAUSSE",
      });
      const chantierEnBaisse = await semerChantierAvecTendances({
        2025: "HAUSSE",
        2026: "BAISSE",
      });

      // When
      const [resultat] = await query.execute({
        territoireCodes: ["REG-53"],
        jalon: 2025,
        jalonParDefaut: 2026,
        chantierIds: [chantierEnHausse.id, chantierEnBaisse.id],
        tendance: "HAUSSE",
      });

      // Then
      expect(resultat.chantiers.map(({ chantier }) => chantier.id)).toEqual([
        chantierEnHausse.id,
      ]);
    }),
  );
});
