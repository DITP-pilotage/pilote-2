import { getPrisma } from "@/server/framework/persistence/PrismaTransaction";
import { personReference } from "@/shared/personne/personReference";
import type { TerritoireRef } from "../../seeds";
import { fixtures } from "@/test/fixtures";
import { seedTerritoire } from "../seedTerritoire";
import { JALON_COURANT } from "../territoires";

/** Le chantier semé sur toute la France : aucun autre scénario ne le peuple. */
export const NATIONAL_CHANTIER_ID = "CH-020";

const REGIONS = "01,02,03,04,06,11,24,27,28,32,44,52,53,75,76,84,93,94".split(
  ",",
);

const DEPARTEMENTS = [
  ...Array.from({ length: 95 }, (_, index) =>
    String(index + 1).padStart(2, "0"),
  ).filter((code) => code !== "20"),
  "2A",
  "2B",
  "971",
  "972",
  "973",
  "974",
  "976",
];

type SeededTerritoire = TerritoireRef & {
  responsablesLocaux: string[];
  coordinateursTerritoriaux: string[];
};

// Identifiants fixes, dérivés du rang du territoire : un cas attend des
// références précises, sans lire la base.
const personId = ({ role, rank }: { role: string; rank: number }) =>
  `${role}-0000-4000-8000-${String(rank).padStart(12, "0")}`;

const RESPONSABLE_LOCAL = "4e5a0b1e";
const COORDINATEUR_TERRITORIAL = "c00d1a7e";

// Un territoire sur douze n'a pas de responsable local, comme dans PILOTE
// (8 départements sur 101 pour CH-050).
const territoire = (ref: TerritoireRef, rank: number): SeededTerritoire => ({
  ...ref,
  responsablesLocaux:
    rank % 12 === 0
      ? []
      : [
          personId({ role: RESPONSABLE_LOCAL, rank: rank * 10 + 1 }),
          personId({ role: RESPONSABLE_LOCAL, rank: rank * 10 + 2 }),
        ],
  coordinateursTerritoriaux: [
    personId({ role: COORDINATEUR_TERRITORIAL, rank }),
  ],
});

const NATIONAL_TERRITOIRES: SeededTerritoire[] = [
  ...REGIONS.map((code) => ({
    territoire_code: `REG-${code}`,
    code_insee: code,
    maille: "REG" as const,
    zone_id: `R${code}`,
  })),
  ...DEPARTEMENTS.map((code) => ({
    territoire_code: `DEPT-${code}`,
    code_insee: code,
    maille: "DEPT" as const,
    zone_id: `D${code}`,
  })),
].map((ref, index) => territoire(ref, index + 1));

const referencesOf = ({
  role,
  codes,
}: {
  role: "responsablesLocaux" | "coordinateursTerritoriaux";
  codes?: string[];
}) =>
  NATIONAL_TERRITOIRES.filter(
    (seeded) => !codes || codes.includes(seeded.territoire_code),
  )
    .flatMap((seeded) => seeded[role])
    .map(personReference);

/** Les responsables locaux du chantier, sur toute la France ou sur `codes`. */
export const responsablesLocaux = (codes?: string[]) =>
  referencesOf({ role: "responsablesLocaux", codes });

/** Les coordinateurs territoriaux du chantier, sur toute la France ou sur `codes`. */
export const coordinateursTerritoriaux = (codes?: string[]) =>
  referencesOf({ role: "coordinateursTerritoriaux", codes });

export const REGION_CODES = REGIONS.map((code) => `REG-${code}`);

/** Un commentaire de synthèse de la longueur de ceux de PILOTE (660 caractères en moyenne pour CH-050). */
const synthese = (rank: number) =>
  [
    `Le comité de pilotage du ${(rank % 27) + 1} septembre a recensé ${20 + rank} demandes d'accompagnement en attente.`,
    `Les ${3 + (rank % 5)} conseillers numériques recrutés couvrent ${40 + (rank % 30)} % des communes du territoire.`,
    "Le marché de formation notifié en juin a démarré avec plusieurs semaines de décalage.",
    "La convention avec le conseil départemental sera soumise au vote de la session de décembre.",
    `Les crédits délégués couvrent ${50 + (rank % 40)} % des besoins exprimés par les opérateurs.`,
    "Un point d'étape est fixé en janvier avec les services de la préfecture et les associations partenaires.",
  ].join(" ");

/**
 * Un chantier suivi sur les 18 régions et les 101 départements, avec ses
 * responsables locaux et ses coordinateurs territoriaux : 220 responsables
 * locaux, l'ordre de grandeur de PILOTE (220 pour CH-050). « Tous les
 * responsables locaux du chantier » y est une question sur 119 territoires.
 */
export async function seedNationalChantier({ authorId }: { authorId: string }) {
  for (const [index, seeded] of NATIONAL_TERRITOIRES.entries()) {
    const {
      responsablesLocaux: responsables_locaux_ids,
      coordinateursTerritoriaux: coordinateurs_territoriaux_ids,
      ...ref
    } = seeded;
    const rank = index + 1;

    await seedTerritoire({
      territoire: ref,
      jalon: JALON_COURANT,
      chantiers: [
        {
          chantierId: NATIONAL_CHANTIER_ID,
          taux: 30 + (rank % 50),
          ecart: (rank % 21) - 10,
          meteo: rank % 4 === 0 ? "NUAGE" : "COUVERT",
          commentaireSynthese: synthese(rank),
          indicateur: {
            valeurInitiale: 100,
            valeurActuelle: 100 + rank,
            valeurCible: 400,
            tauxAvancement: 30 + (rank % 50),
          },
        },
      ],
      authorId,
    });

    // Sans compte, une personne n'est ni dans l'Annuaire ni dans `get_personnes`.
    for (const id of [
      ...responsables_locaux_ids,
      ...coordinateurs_territoriaux_ids,
    ]) {
      await fixtures.utilisateur({
        id,
        prenom: "Personne",
        nom: ref.territoire_code,
        email: `${id}@pilote.test`,
      });
    }

    await getPrisma().chantier_territoire.updateMany({
      where: { id: NATIONAL_CHANTIER_ID, territoire_code: ref.territoire_code },
      data: { responsables_locaux_ids, coordinateurs_territoriaux_ids },
    });
  }
}
