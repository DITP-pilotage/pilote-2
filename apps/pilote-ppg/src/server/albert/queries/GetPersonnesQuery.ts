import { $Enums } from "@prisma/client";
import type { Inject } from "@/server/albert/module";

export type ChantierPersonnes = {
  id: string;
  nom: string;
  directeursProjetIds: string[];
};

export type TerritoirePersonnes = {
  code: string;
  nom: string;
  maille: $Enums.Maille;
};

export type AffectationTerritoire = {
  chantierId: string;
  territoireCode: string;
  estApplicable: boolean;
  responsablesLocauxIds: string[];
  coordinateursTerritoriauxIds: string[];
};

export type GetPersonnesResult = {
  chantiers: ChantierPersonnes[];
  territoires: TerritoirePersonnes[];
  affectations: AffectationTerritoire[];
};

const ORDRE_DES_MAILLES: Record<$Enums.Maille, number> = {
  NAT: 0,
  REG: 1,
  DEPT: 2,
};

/**
 * Les personnes qui suivent des chantiers, comme la page Annuaire les lit :
 * directeurs de projet sur le chantier, responsables locaux et coordinateurs
 * territoriaux sur chaque territoire. Seules les personnes qui ont un compte
 * sont renvoyées, sans rien lire d'autre du chantier.
 */
export class GetPersonnesQuery {
  constructor(
    private readonly deps: Inject<"prisma" | "utilisateurRepository">,
  ) {}

  async execute({
    chantierIds,
    territoireCodes,
  }: {
    chantierIds: string[];
    territoireCodes: string[];
  }): Promise<GetPersonnesResult> {
    const prisma = this.deps.prisma.getInstance();
    const publie = { statut: $Enums.type_statut.PUBLIE };

    const [chantiers, territoires, lignes] = await Promise.all([
      prisma.chantier_identite.findMany({
        where: { id: { in: chantierIds }, ...publie },
        orderBy: { id: "asc" },
        select: { id: true, nom: true, directeurs_projet_ids: true },
      }),
      prisma.territoire.findMany({
        where: { code: { in: territoireCodes } },
        orderBy: { code: "asc" },
        select: { code: true, nom_affiche: true, maille: true },
      }),
      prisma.chantier_territoire.findMany({
        where: {
          id: { in: chantierIds },
          territoire_code: { in: territoireCodes },
          chantier_identite: publie,
        },
        orderBy: [{ territoire_code: "asc" }, { id: "asc" }],
        select: {
          id: true,
          territoire_code: true,
          est_applicable: true,
          responsables_locaux_ids: true,
          coordinateurs_territoriaux_ids: true,
        },
      }),
    ]);

    const comptes = await this.deps.utilisateurRepository.recupererParIds([
      ...chantiers.flatMap((chantier) => chantier.directeurs_projet_ids),
      ...lignes.flatMap((ligne) => [
        ...ligne.responsables_locaux_ids,
        ...ligne.coordinateurs_territoriaux_ids,
      ]),
    ]);
    const avecCompte = (ids: string[]) => ids.filter((id) => comptes.has(id));

    return {
      chantiers: chantiers.map((chantier) => ({
        id: chantier.id,
        nom: chantier.nom,
        directeursProjetIds: avecCompte(chantier.directeurs_projet_ids),
      })),
      territoires: territoires
        .map((territoire) => ({
          code: territoire.code,
          nom: territoire.nom_affiche,
          maille: territoire.maille,
        }))
        .toSorted(
          (left, right) =>
            ORDRE_DES_MAILLES[left.maille] - ORDRE_DES_MAILLES[right.maille],
        ),
      affectations: lignes.map((ligne) => ({
        chantierId: ligne.id,
        territoireCode: ligne.territoire_code,
        estApplicable: ligne.est_applicable === true,
        responsablesLocauxIds: avecCompte(ligne.responsables_locaux_ids),
        coordinateursTerritoriauxIds: avecCompte(
          ligne.coordinateurs_territoriaux_ids,
        ),
      })),
    };
  }
}
