import { z } from "zod";
import type { Perimetre } from "@/server/albert/domain/Perimetre";
import type { TerritoireResolver } from "@/server/albert/domain/TerritoireResolver";

export const TERRITOIRE_NATIONAL = "NAT-FR";

/**
 * Une variante de périmètre par type. Chaque outil compose sa
 * `z.discriminatedUnion("type", [...])` avec les seules variantes qu'il
 * accepte : le LLM ne voit jamais une variante qu'il n'a pas le droit
 * d'utiliser.
 *
 * `z.enum` plutôt que `z.literal` : le JSON Schema porte alors un `enum`, que
 * gpt-oss lit, et non un `const`, qu'il ignorait (près d'un premier appel sur
 * deux inventait son `type`). Les variantes n'ont pas de description : il
 * recopiait « Toutes les régions » dans le `type`. Le sens de chaque type vit
 * dans `descriptionPerimetre`.
 */
export const variantesPerimetre = {
  SELECTION: z.object({
    type: z.enum(["SELECTION"]),
    territoire_codes: z
      .array(z.string())
      .min(1)
      .describe("Codes des territoires (ex: ['DEPT-59', 'REG-53', 'NAT-FR'])"),
  }),
  REGION_ET_SES_DEPARTEMENTS: z.object({
    type: z.enum(["REGION_ET_SES_DEPARTEMENTS"]),
    region_code: z
      .string()
      .regex(/^REG-/)
      .describe("Code de la région (ex: REG-53)"),
  }),
  FRANCE_ET_SES_REGIONS: z.object({
    type: z.enum(["FRANCE_ET_SES_REGIONS"]),
  }),
  HABILITATION_REGION: z.object({ type: z.enum(["HABILITATION_REGION"]) }),
  HABILITATION_DEPARTEMENT: z.object({
    type: z.enum(["HABILITATION_DEPARTEMENT"]),
  }),
  HABILITATION_TERRITOIRE: z.object({
    type: z.enum(["HABILITATION_TERRITOIRE"]),
  }),
} satisfies {
  [Type in Perimetre["type"]]: z.ZodType<Extract<Perimetre, { type: Type }>>;
};

const SENS_DES_TYPES: Record<Perimetre["type"], string> = {
  SELECTION:
    "SELECTION, avec territoire_codes : des territoires précis, désignés par leurs codes. Un territoire seul, région comprise (« en Bretagne », « la Normandie »), est une SELECTION de son seul code : ses départements n'en font pas partie",
  REGION_ET_SES_DEPARTEMENTS:
    "REGION_ET_SES_DEPARTEMENTS, avec region_code : une région et tous ses départements, seulement quand la demande cite les départements (« la Bretagne et ses départements », « les départements bretons », « détaille par département ») ; jamais pour une région seule",
  FRANCE_ET_SES_REGIONS:
    "FRANCE_ET_SES_REGIONS, sans autre champ : la France (NAT-FR) et toutes ses régions",
  HABILITATION_REGION:
    "HABILITATION_REGION, sans autre champ : toutes les régions auxquelles l'utilisateur est habilité, sans la France",
  HABILITATION_DEPARTEMENT:
    "HABILITATION_DEPARTEMENT, sans autre champ : tous les départements auxquels l'utilisateur est habilité",
  HABILITATION_TERRITOIRE:
    "HABILITATION_TERRITOIRE, sans autre champ : tous les territoires auxquels l'utilisateur est habilité, France, régions et départements",
};

/** La description du `perimetre` d'un outil, qui liste les seuls types qu'il accepte. */
export function descriptionPerimetre({
  types,
}: {
  types: Perimetre["type"][];
}): string {
  return [
    "Les territoires visés, en un seul appel : jamais un appel par territoire. `type` vaut exactement l'une de ces valeurs :",
    ...types.map((type) => `- ${SENS_DES_TYPES[type]}`),
  ].join("\n");
}

/** Les territoires que l'utilisateur désigne : ils doivent lui être accessibles, contrairement à ceux résolus ensuite. */
function territoiresDesignes({
  perimetre,
}: {
  perimetre: Perimetre;
}): string[] {
  switch (perimetre.type) {
    case "SELECTION":
      return perimetre.territoire_codes;
    case "REGION_ET_SES_DEPARTEMENTS":
      return [perimetre.region_code];
    case "FRANCE_ET_SES_REGIONS":
      return [TERRITOIRE_NATIONAL];
    case "HABILITATION_REGION":
    case "HABILITATION_DEPARTEMENT":
    case "HABILITATION_TERRITOIRE":
      return [];
  }
}

/**
 * Les codes du périmètre accessibles à l'utilisateur, ou le premier territoire
 * désigné qui ne l'est pas : à chaque outil de décider comment refuser.
 */
export async function resoudrePerimetreAccessible({
  perimetre,
  territoiresAccessibles,
  territoireResolver,
}: {
  perimetre: Perimetre;
  territoiresAccessibles: string[];
  territoireResolver: TerritoireResolver;
}): Promise<{ territoireInaccessible: string } | { codes: string[] }> {
  const territoireInaccessible = territoiresDesignes({ perimetre }).find(
    (code) => !territoiresAccessibles.includes(code),
  );
  if (territoireInaccessible) {
    return { territoireInaccessible };
  }
  const codes = await territoireResolver.resoudre(perimetre);
  return {
    codes: codes.filter((code) => territoiresAccessibles.includes(code)),
  };
}
