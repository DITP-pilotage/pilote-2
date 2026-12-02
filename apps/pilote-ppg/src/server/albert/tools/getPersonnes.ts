import { tool } from "ai";
import { z } from "zod";
import { chantierIdsSchema } from "@/server/albert/tools/chantierId";
import type { TerritoireResolver } from "@/server/albert/domain/TerritoireResolver";
import type { GetPersonnesQuery } from "@/server/albert/queries/GetPersonnesQuery";
import type { GetTerritoiresIdentiteQuery } from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";
import {
  descriptionPerimetre,
  variantesPerimetre,
} from "@/server/albert/tools/perimetre";
import {
  clarificationResponsables,
  composerLignes,
  type GetPersonnesOutput,
  MAX_PERSONNES_ECRITES,
  personnesVersModele,
  type RolePersonne,
  ROLES_PERSONNES,
  sortiePersonnes,
} from "@/server/albert/tools/sortiePersonnes";

// Pour un seul rôle, le modèle écrit la valeur sans tableau (19 premiers
// appels sur 24) : la refuser lui coûtait une étape de plus pour la réécrire.
const MAILLES_PERSONNES = ["region", "departement"] as const;

// « Les responsables », sans dire lesquels : l'outil fait choisir entre tous
// les rôles et les seuls responsables locaux. Laissé au modèle, le choix
// comptait deux à quatre options, et un clic sur l'une reposait la question
// une fois sur deux.
const ROLE_A_PRECISER = "responsables";
const ROLES_DEMANDABLES = [...ROLES_PERSONNES, ROLE_A_PRECISER] as const;

const rolesSchema = z.union([
  z.array(z.enum(ROLES_DEMANDABLES)).min(1),
  z.enum(ROLES_DEMANDABLES).transform((role) => [role]),
]);

const estRolePrecis = (
  role: (typeof ROLES_DEMANDABLES)[number],
): role is RolePersonne => role !== ROLE_A_PRECISER;

export const getPersonnesInputSchema = z.object({
  roles: rolesSchema.describe(
    "Rôles demandés (ex: ['responsables_locaux'], ['directeurs_projet', 'coordinateurs_territoriaux']). Un seul appel pour plusieurs rôles. `responsables` : la demande dit « les responsables » sans préciser lesquels (ni « locaux », ni « des données »), avec ou sans territoire ; l'outil affiche alors lui-même le choix à l'utilisateur.",
  ),
  // Facultatif : pour les directeurs de projet, que le chantier porte, le
  // modèle l'omettait, et l'appel refusé lui coûtait une étape de plus.
  perimetre: z
    .discriminatedUnion("type", [
      variantesPerimetre.SELECTION,
      variantesPerimetre.REGION_ET_SES_DEPARTEMENTS,
      variantesPerimetre.HABILITATION_REGION,
      variantesPerimetre.HABILITATION_DEPARTEMENT,
      variantesPerimetre.HABILITATION_TERRITOIRE,
    ])
    .optional()
    .describe(
      `Les territoires des responsables locaux et des coordinateurs territoriaux ; sans effet sur les directeurs de projet. Omis : tous les territoires.\n${descriptionPerimetre(
        {
          types: [
            "SELECTION",
            "REGION_ET_SES_DEPARTEMENTS",
            "HABILITATION_REGION",
            "HABILITATION_DEPARTEMENT",
            "HABILITATION_TERRITOIRE",
          ],
        },
      )}`,
    ),
  // « Les départements bretons » se lit avec la région et ses départements :
  // sans ce filtre, la réponse citait aussi les responsables de la région
  // (11 essais sur 15), une consigne dans le résultat n'y changeant rien.
  mailles: z
    .union([
      z.array(z.enum(MAILLES_PERSONNES)).min(1),
      z.enum(MAILLES_PERSONNES).transform((maille) => [maille]),
    ])
    .optional()
    .describe(
      "Ne garde que les territoires de ces mailles (ex: ['departement'] pour « les départements bretons », sans la région ; ['region'] pour « les régions »). Omis : régions et départements du périmètre.",
    ),
  chantier_ids: chantierIdsSchema
    .optional()
    .describe(
      "Identifiants de chantiers (ex: ['CH-001', 'CH-042']). Si fourni, restreint aux personnes de ces chantiers. Omettre pour tous les chantiers.",
    ),
});

export type GetPersonnesInput = z.infer<typeof getPersonnesInputSchema>;

const HABILITATION_TERRITOIRE = { type: "HABILITATION_TERRITOIRE" } as const;

const MAILLE_DU_FILTRE = { region: "REG", departement: "DEPT" } as const;

export function createGetPersonnesTool({
  getPersonnesQuery,
  territoireResolver,
  getTerritoiresIdentiteQuery,
}: {
  getPersonnesQuery: GetPersonnesQuery;
  territoireResolver: TerritoireResolver;
  getTerritoiresIdentiteQuery: GetTerritoiresIdentiteQuery;
}) {
  return ({
    territoiresAccessibles,
    chantiersAccessibles,
  }: {
    territoiresAccessibles: string[];
    chantiersAccessibles: string[];
  }) => {
    return tool<GetPersonnesInput, GetPersonnesOutput, Record<string, never>>({
      description: `Renvoie les personnes qui suivent des chantiers, par rôle :
- \`directeurs_projet\` : portés par le chantier, les mêmes sur tous les territoires ;
- \`responsables_locaux\` : portés par chaque territoire du chantier, région ou département ; seulement quand la demande dit « locaux » : « les responsables du CH-007 en Bretagne » reste le rôle \`responsables\` ;
- \`coordinateurs_territoriaux\` : portés par chaque territoire, région ou département, les mêmes pour tous ses chantiers.
- \`lignes\` : une ligne par chantier (directeurs de projet), par territoire et chantier (responsables locaux) ou par territoire (coordinateurs territoriaux) ; \`personnes\` porte les références des personnes, à recopier telles quelles pour les citer ; \`maille\` dit si le territoire est une région ou un département.
- \`tableau_affiche\` : au-delà de ${MAX_PERSONNES_ECRITES} personnes, le tableau est affiché à l'utilisateur à ta place, avec leur nom, et tu n'en reçois que les \`totaux\` ; suis la \`consigne\`.
- \`sans_personne\` : ce qui n'a personne de renseigné pour ce rôle ; dis-le, ce n'est pas une erreur.
- \`territoires_hors_acces\`, \`chantiers_hors_acces\` : hors du périmètre de l'utilisateur ; ce n'est pas une absence de personnes.
- \`acces_refuse\` : l'utilisateur n'a accès à aucun des chantiers demandés.
- \`precision_demandee\` : le rôle \`responsables\` a fait afficher le choix à l'utilisateur ; suis la \`consigne\`.
Utilise-le pour : « qui est… », « qui sont… », la liste, l'annuaire ou le contact des directeurs de projet, des responsables locaux ou des coordinateurs territoriaux, d'un chantier, d'un territoire ou de toute la France (« tous les responsables locaux du CH-012 » : périmètre HABILITATION_TERRITOIRE), en un seul appel.
Ne l'utilise pas pour :
- l'auteur d'une synthèse des résultats ou d'un commentaire → get_chantier_commentaires ;
- le responsable des données d'un indicateur → get_indicateurs.`,
      inputSchema: getPersonnesInputSchema,
      execute: async (input): Promise<GetPersonnesOutput> => {
        const roles = input.roles.filter(estRolePrecis);
        if (roles.length < input.roles.length) {
          return clarificationResponsables({
            chantierIds: input.chantier_ids ?? [],
            perimetre: input.perimetre,
            territoires: await getTerritoiresIdentiteQuery.execute(),
          });
        }

        const chantiersDemandes =
          input.chantier_ids && input.chantier_ids.length > 0
            ? input.chantier_ids
            : undefined;
        const chantierIds = (chantiersDemandes ?? chantiersAccessibles).filter(
          (id) => chantiersAccessibles.includes(id),
        );
        if (chantierIds.length === 0) {
          return {
            ...sortiePersonnes({ lignes: [], sansPersonne: [] }),
            acces_refuse: true,
          };
        }

        const perimetre = input.perimetre ?? HABILITATION_TERRITOIRE;
        const codes = await territoireResolver.resoudre(perimetre);
        const horsAcces = codes.filter(
          (code) => !territoiresAccessibles.includes(code),
        );
        // Un ensemble (« tous les départements ») se lit comme ceux de
        // l'utilisateur : seuls les territoires qu'il désigne sont signalés.
        const territoiresDesignes =
          perimetre.type === "SELECTION" ||
          perimetre.type === "REGION_ET_SES_DEPARTEMENTS";
        const chantiersHorsAcces = (chantiersDemandes ?? []).filter(
          (id) => !chantiersAccessibles.includes(id),
        );

        const result = await getPersonnesQuery.execute({
          chantierIds,
          territoireCodes: codes.filter((code) =>
            territoiresAccessibles.includes(code),
          ),
        });

        const mailles = input.mailles?.map(
          (maille) => MAILLE_DU_FILTRE[maille],
        );

        return {
          ...sortiePersonnes(
            composerLignes({
              roles,
              result: mailles
                ? {
                    ...result,
                    territoires: result.territoires.filter((territoire) =>
                      mailles.some((maille) => maille === territoire.maille),
                    ),
                  }
                : result,
              chantiersNommes: chantiersDemandes !== undefined,
            }),
          ),
          ...(territoiresDesignes &&
            horsAcces.length > 0 && { territoires_hors_acces: horsAcces }),
          ...(chantiersHorsAcces.length > 0 && {
            chantiers_hors_acces: chantiersHorsAcces,
          }),
        };
      },
      toModelOutput: personnesVersModele,
    });
  };
}
