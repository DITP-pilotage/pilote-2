import type { $Enums } from "@prisma/client";
import { createIntegrationTest } from "@/test/createIntegrationTest";
import { fixtures } from "@/test/fixtures";
import { PrismaPilote } from "@/server/framework/persistence/PrismaPilote";
import { GetPvaEnCoursQuery } from "@/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery";

const FINISTERE = {
  territoire_code: "DEPT-29",
  code_insee: "29",
  maille: "DEPT",
  zone_id: "D29",
} as const;
const ILLE_ET_VILAINE = {
  territoire_code: "DEPT-35",
  code_insee: "35",
  maille: "DEPT",
  zone_id: "D35",
} as const;

type Territoire = typeof FINISTERE | typeof ILLE_ET_VILAINE;

async function seedChantier({
  id,
  statut = "PUBLIE",
}: { id?: string; statut?: "PUBLIE" | "BROUILLON" } = {}) {
  const chantier = await fixtures.chantierIdentite({ id, statut });
  for (const territoire of [FINISTERE, ILLE_ET_VILAINE]) {
    await fixtures.chantierTerritoire({ id: chantier.id, ...territoire });
  }
  return chantier;
}

async function seedIndicateur({
  id,
  chantierId,
  territoire = FINISTERE,
  statut = "PUBLIE",
  estApplicable = true,
}: {
  id?: string;
  chantierId: string;
  territoire?: Territoire;
  statut?: $Enums.type_statut_indicateur;
  estApplicable?: boolean;
}) {
  const indicateur = await fixtures.indicateurIdentite({
    id,
    chantier_id: chantierId,
    nom: "Nombre de France Services labellisées",
    unite_mesure: "Nombre",
    statut,
  });
  await fixtures.indicateurTerritoire({
    id: indicateur.id,
    chantier_id: chantierId,
    ...territoire,
    est_applicable: estApplicable,
  });
  return indicateur;
}

async function evenement({
  indicateurId,
  territoire = FINISTERE,
  type,
  ordre,
  auteurId,
  dateValeur = "2026-03-01",
  valeur = 44,
  donneesComplementaires = {
    motif: "Trois structures oubliées",
    source_donnee_methode_calcul: "Liste préfectorale",
  },
  dateCreation = "2026-04-02",
}: {
  indicateurId: string;
  territoire?: Territoire;
  type: $Enums.type_evenement;
  ordre: number;
  auteurId: string;
  dateValeur?: string;
  valeur?: number;
  donneesComplementaires?: Record<string, string>;
  dateCreation?: string;
}) {
  await fixtures.indicateurTerritoireValeurEvenement({
    indic_id: indicateurId,
    territoire_code: territoire.territoire_code,
    type_evenement: type,
    ordre,
    id_auteur_modification: auteurId,
    date_valeur: new Date(dateValeur),
    valeur,
    donnees_complementaires: donneesComplementaires,
    date_creation: new Date(dateCreation),
  });
}

describe("GetPvaEnCoursQuery", () => {
  const query = new GetPvaEnCoursQuery({ prisma: new PrismaPilote() });

  it(
    "renvoie les PVA créées, modifiées ou dont la réception est accusée",
    createIntegrationTest(async () => {
      // Given
      const auteur = await fixtures.utilisateur();
      const chantier = await seedChantier();
      const creee = await seedIndicateur({ chantierId: chantier.id });
      const modifiee = await seedIndicateur({ chantierId: chantier.id });
      const accusee = await seedIndicateur({ chantierId: chantier.id });
      await evenement({
        indicateurId: creee.id,
        type: "PROPOSITION_VALEUR_CREEE",
        ordre: 1,
        auteurId: auteur.id,
      });
      await evenement({
        indicateurId: modifiee.id,
        type: "PROPOSITION_VALEUR_CREEE",
        ordre: 1,
        auteurId: auteur.id,
      });
      await evenement({
        indicateurId: modifiee.id,
        type: "PROPOSITION_VALEUR_MODIFIEE",
        ordre: 2,
        auteurId: auteur.id,
      });
      await evenement({
        indicateurId: accusee.id,
        type: "PROPOSITION_VALEUR_CREEE",
        ordre: 1,
        auteurId: auteur.id,
      });
      await evenement({
        indicateurId: accusee.id,
        type: "PROPOSITION_VALEUR_ACCUSEE_RECEPTION",
        ordre: 2,
        auteurId: auteur.id,
      });

      // When
      const lignes = await query.execute({
        chantierIds: [chantier.id],
        territoireCodes: [FINISTERE.territoire_code],
      });

      // Then
      expect(
        lignes.map(({ indicateurId, etat }) => ({ indicateurId, etat })),
      ).toEqual(
        [
          { indicateurId: creee.id, etat: "EN_ATTENTE" },
          { indicateurId: modifiee.id, etat: "EN_ATTENTE" },
          { indicateurId: accusee.id, etat: "RECEPTION_ACCUSEE" },
        ].sort((gauche, droite) =>
          gauche.indicateurId.localeCompare(droite.indicateurId),
        ),
      );
    }),
  );

  it(
    "exclut les PVA acceptées, refusées, supprimées ou ignorées",
    createIntegrationTest(async () => {
      // Given
      const auteur = await fixtures.utilisateur();
      const chantier = await seedChantier();
      const typesTermines: $Enums.type_evenement[] = [
        "PROPOSITION_VALEUR_ACCEPTEE",
        "PROPOSITION_VALEUR_ACCEPTEE_AVEC_MODIFICATION",
        "PROPOSITION_VALEUR_REFUSEE",
        "PROPOSITION_VALEUR_SUPPRIMEE",
        "PROPOSITION_VALEUR_IGNOREE_VALEUR_MODIFIEE",
        "PROPOSITION_VALEUR_IGNOREE_VALEUR_HISTORISEE",
      ];
      for (const type of typesTermines) {
        const indicateur = await seedIndicateur({ chantierId: chantier.id });
        await evenement({
          indicateurId: indicateur.id,
          type: "PROPOSITION_VALEUR_CREEE",
          ordre: 1,
          auteurId: auteur.id,
        });
        await evenement({
          indicateurId: indicateur.id,
          type,
          ordre: 2,
          auteurId: auteur.id,
        });
      }

      // When
      const lignes = await query.execute({
        chantierIds: [chantier.id],
        territoireCodes: [FINISTERE.territoire_code],
      });

      // Then
      expect(lignes).toEqual([]);
    }),
  );

  it(
    "reprend le contenu de la proposition quand la réception est accusée",
    createIntegrationTest(async () => {
      // Given
      const proposante = await fixtures.utilisateur({
        prenom: "Marie",
        nom: "Dupont",
      });
      const directionDeProjet = await fixtures.utilisateur({
        prenom: "Jean",
        nom: "Martin",
      });
      const chantier = await seedChantier();
      const indicateur = await seedIndicateur({ chantierId: chantier.id });
      await evenement({
        indicateurId: indicateur.id,
        type: "PROPOSITION_VALEUR_CREEE",
        ordre: 1,
        auteurId: proposante.id,
        valeur: 44,
        dateCreation: "2026-04-02",
      });
      await evenement({
        indicateurId: indicateur.id,
        type: "PROPOSITION_VALEUR_ACCUSEE_RECEPTION",
        ordre: 2,
        auteurId: directionDeProjet.id,
        valeur: 99,
        donneesComplementaires: { motif: "Bien reçu" },
        dateCreation: "2026-04-10",
      });

      // When
      const lignes = await query.execute({
        chantierIds: [chantier.id],
        territoireCodes: [FINISTERE.territoire_code],
      });

      // Then
      expect(lignes).toEqual([
        {
          chantierId: chantier.id,
          chantierNom: chantier.nom,
          indicateurId: indicateur.id,
          indicateurNom: "Nombre de France Services labellisées",
          unite: "Nombre",
          maille: "DEPT",
          territoireCode: "DEPT-29",
          territoireNomAffiche: expect.stringContaining("Finistère"),
          valeurAvancement: null,
          dateValeurAvancement: null,
          valeurProposee: 44,
          dateValeurProposee: "2026-03-01",
          dateProposition: "2026-04-02",
          etat: "RECEPTION_ACCUSEE",
          dateReceptionAccusee: "2026-04-10",
          motif: "Trois structures oubliées",
          sourceDonneeEtMethodeCalcul: "Liste préfectorale",
          auteur: "Marie Dupont",
        },
      ]);
    }),
  );

  it(
    "garde le flux en cours quand une autre date de valeur du même indicateur est refusée",
    createIntegrationTest(async () => {
      // Given
      const auteur = await fixtures.utilisateur();
      const chantier = await seedChantier();
      const indicateur = await seedIndicateur({ chantierId: chantier.id });
      await evenement({
        indicateurId: indicateur.id,
        type: "PROPOSITION_VALEUR_CREEE",
        ordre: 1,
        auteurId: auteur.id,
        dateValeur: "2025-12-01",
      });
      await evenement({
        indicateurId: indicateur.id,
        type: "PROPOSITION_VALEUR_REFUSEE",
        ordre: 2,
        auteurId: auteur.id,
        dateValeur: "2025-12-01",
      });
      await evenement({
        indicateurId: indicateur.id,
        type: "PROPOSITION_VALEUR_CREEE",
        ordre: 1,
        auteurId: auteur.id,
        dateValeur: "2026-03-01",
      });

      // When
      const lignes = await query.execute({
        chantierIds: [chantier.id],
        territoireCodes: [FINISTERE.territoire_code],
      });

      // Then
      expect(
        lignes.map(({ indicateurId, dateValeurProposee }) => ({
          indicateurId,
          dateValeurProposee,
        })),
      ).toEqual([
        { indicateurId: indicateur.id, dateValeurProposee: "2026-03-01" },
      ]);
    }),
  );

  it(
    "donne la dernière valeur d'avancement connue, et null sans jalon",
    createIntegrationTest(async () => {
      // Given
      const auteur = await fixtures.utilisateur();
      const chantier = await seedChantier();
      const deuxJalons = await seedIndicateur({ chantierId: chantier.id });
      const jalonAncienSeul = await seedIndicateur({ chantierId: chantier.id });
      const sansJalon = await seedIndicateur({ chantierId: chantier.id });
      // Le jalon le plus ancien est inséré en premier : sans le tri, il serait renvoyé
      for (const [indicateurId, jalon, valeur, date] of [
        [deuxJalons.id, 2025, 30, "2025-06-01"],
        [deuxJalons.id, 2026, 41, "2026-03-01"],
        [jalonAncienSeul.id, 2025, 30, "2025-06-01"],
      ] as const) {
        await fixtures.indicateurTerritoireJalon({
          id: indicateurId,
          ...FINISTERE,
          jalon,
          valeur_actuelle: valeur,
          date_valeur_actuelle: new Date(date),
        });
      }
      for (const indicateur of [deuxJalons, jalonAncienSeul, sansJalon]) {
        await evenement({
          indicateurId: indicateur.id,
          type: "PROPOSITION_VALEUR_CREEE",
          ordre: 1,
          auteurId: auteur.id,
        });
      }

      // When
      const lignes = await query.execute({
        chantierIds: [chantier.id],
        territoireCodes: [FINISTERE.territoire_code],
      });

      // Then
      expect(
        lignes.map(
          ({ indicateurId, valeurAvancement, dateValeurAvancement }) => ({
            indicateurId,
            valeurAvancement,
            dateValeurAvancement,
          }),
        ),
      ).toEqual(
        [
          {
            indicateurId: deuxJalons.id,
            valeurAvancement: 41,
            dateValeurAvancement: "2026-03-01",
          },
          {
            indicateurId: jalonAncienSeul.id,
            valeurAvancement: 30,
            dateValeurAvancement: "2025-06-01",
          },
          {
            indicateurId: sansJalon.id,
            valeurAvancement: null,
            dateValeurAvancement: null,
          },
        ].sort((gauche, droite) =>
          gauche.indicateurId.localeCompare(droite.indicateurId),
        ),
      );
    }),
  );

  it(
    "exclut les indicateurs non applicables, non publiés et les chantiers non publiés",
    createIntegrationTest(async () => {
      // Given
      const auteur = await fixtures.utilisateur();
      const chantierPublie = await seedChantier();
      const chantierBrouillon = await seedChantier({ statut: "BROUILLON" });
      const exclus = [
        await seedIndicateur({
          chantierId: chantierPublie.id,
          estApplicable: false,
        }),
        await seedIndicateur({
          chantierId: chantierPublie.id,
          statut: "SUPPRIME",
        }),
        await seedIndicateur({ chantierId: chantierBrouillon.id }),
      ];
      for (const indicateur of exclus) {
        await evenement({
          indicateurId: indicateur.id,
          type: "PROPOSITION_VALEUR_CREEE",
          ordre: 1,
          auteurId: auteur.id,
        });
      }

      // When
      const lignes = await query.execute({
        chantierIds: [chantierPublie.id, chantierBrouillon.id],
        territoireCodes: [FINISTERE.territoire_code],
      });

      // Then
      expect(lignes).toEqual([]);
    }),
  );

  it(
    "filtre par chantier, territoire et indicateur",
    createIntegrationTest(async () => {
      // Given
      const auteur = await fixtures.utilisateur();
      const chantier = await seedChantier();
      const autreChantier = await seedChantier();
      const retenu = await seedIndicateur({ chantierId: chantier.id });
      const autreIndicateur = await seedIndicateur({ chantierId: chantier.id });
      const autreTerritoire = await seedIndicateur({
        chantierId: chantier.id,
        territoire: ILLE_ET_VILAINE,
      });
      const horsChantier = await seedIndicateur({
        chantierId: autreChantier.id,
      });
      for (const [indicateur, territoire] of [
        [retenu, FINISTERE],
        [autreIndicateur, FINISTERE],
        [autreTerritoire, ILLE_ET_VILAINE],
        [horsChantier, FINISTERE],
      ] as const) {
        await evenement({
          indicateurId: indicateur.id,
          territoire,
          type: "PROPOSITION_VALEUR_CREEE",
          ordre: 1,
          auteurId: auteur.id,
        });
      }

      // When
      const lignes = await query.execute({
        chantierIds: [chantier.id],
        territoireCodes: [FINISTERE.territoire_code],
        indicateurIds: [retenu.id],
      });

      // Then
      expect(lignes.map(({ indicateurId }) => indicateurId)).toEqual([
        retenu.id,
      ]);
    }),
  );

  it(
    "renvoie null pour un motif ou une source absents",
    createIntegrationTest(async () => {
      // Given
      const auteur = await fixtures.utilisateur();
      const chantier = await seedChantier();
      const indicateur = await seedIndicateur({ chantierId: chantier.id });
      await evenement({
        indicateurId: indicateur.id,
        type: "PROPOSITION_VALEUR_CREEE",
        ordre: 1,
        auteurId: auteur.id,
        donneesComplementaires: { motif: "" },
      });

      // When
      const lignes = await query.execute({
        chantierIds: [chantier.id],
        territoireCodes: [FINISTERE.territoire_code],
      });

      // Then
      expect(
        lignes.map(({ motif, sourceDonneeEtMethodeCalcul }) => ({
          motif,
          sourceDonneeEtMethodeCalcul,
        })),
      ).toEqual([{ motif: null, sourceDonneeEtMethodeCalcul: null }]);
    }),
  );

  it(
    "trie par chantier, puis par indicateur et par territoire",
    createIntegrationTest(async () => {
      // Given
      const auteur = await fixtures.utilisateur();
      // Le premier chantier porte le dernier indicateur : le chantier passe avant l'indicateur.
      const chantierB = await seedChantier({ id: "CH-PVA-B" });
      const chantierA = await seedChantier({ id: "CH-PVA-A" });
      const indicateurDeB = await seedIndicateur({
        id: "IND-PVA-1",
        chantierId: chantierB.id,
      });
      const indicateurDeA = await seedIndicateur({
        id: "IND-PVA-2",
        chantierId: chantierA.id,
        territoire: ILLE_ET_VILAINE,
      });
      await fixtures.indicateurTerritoire({
        id: indicateurDeA.id,
        chantier_id: chantierA.id,
        ...FINISTERE,
        est_applicable: true,
      });
      for (const [indicateur, territoire] of [
        [indicateurDeB, FINISTERE],
        [indicateurDeA, ILLE_ET_VILAINE],
        [indicateurDeA, FINISTERE],
      ] as const) {
        await evenement({
          indicateurId: indicateur.id,
          territoire,
          type: "PROPOSITION_VALEUR_CREEE",
          ordre: 1,
          auteurId: auteur.id,
        });
      }

      // When
      const lignes = await query.execute({
        chantierIds: [chantierA.id, chantierB.id],
        territoireCodes: [
          FINISTERE.territoire_code,
          ILLE_ET_VILAINE.territoire_code,
        ],
      });

      // Then
      expect(
        lignes.map(({ chantierId, indicateurId, territoireCode }) => ({
          chantierId,
          indicateurId,
          territoireCode,
        })),
      ).toEqual([
        {
          chantierId: "CH-PVA-A",
          indicateurId: "IND-PVA-2",
          territoireCode: "DEPT-29",
        },
        {
          chantierId: "CH-PVA-A",
          indicateurId: "IND-PVA-2",
          territoireCode: "DEPT-35",
        },
        {
          chantierId: "CH-PVA-B",
          indicateurId: "IND-PVA-1",
          territoireCode: "DEPT-29",
        },
      ]);
    }),
  );
});
