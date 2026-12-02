import { tool } from "ai";
import { z } from "zod";
import { configuration } from "@/config";
import { getAnneeDateDeBascule } from "@/components/_commons/IndicateursChantier/Bloc/ValeurEtDate/getAnneeDateDeBascule";
import type { GetPvaEnCoursQuery } from "@/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery";
import type { GetIndicateursIdentiteQuery } from "@/server/chantiers/query/GetIndicateursIdentiteQuery";
import type { GetTerritoiresIdentiteQuery } from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";
import type { TerritoireResolver } from "@/server/albert/domain/TerritoireResolver";
import { TERRITOIRE_NATIONAL } from "@/server/albert/tools/perimetre";
import { resumerPvaEnCours } from "@/server/albert/tools/resumePvaEnCours";
import {
  pvaEnCoursVersModele,
  versLignePvaDetail,
  type GetPvaEnCoursOutput,
} from "@/server/albert/tools/sortiePvaEnCours";
import {
  chantierIdsIndicateursSchema,
  CONSIGNE_ACCES_REFUSE,
  indicateurIdsSchema,
  libellePerimetre,
  perimetreIndicateursSchema,
  resoudreAccesIndicateurs,
} from "@/server/albert/tools/socleValeursIndicateurs";

export const getPvaEnCoursInputSchema = z.object({
  chantier_ids: chantierIdsIndicateursSchema,
  indicateur_ids: indicateurIdsSchema,
  perimetre: perimetreIndicateursSchema,
});

type GetPvaEnCoursInput = z.infer<typeof getPvaEnCoursInputSchema>;

/**
 * Aucune PVA n'existe au national, et presque toutes sont départementales :
 * « en France » désigne tous les territoires, « en Bretagne » la région et ses
 * départements, comme le signalement des chantiers en région. Sans cela, la
 * réponse serait vide ou presque, et le modèle la prendrait pour définitive.
 */
function perimetreDesPva(
  perimetre: GetPvaEnCoursInput["perimetre"],
): GetPvaEnCoursInput["perimetre"] {
  if (perimetre.type !== "SELECTION") return perimetre;
  const codes = [...new Set(perimetre.territoire_codes)];
  if (codes.every((code) => code === TERRITOIRE_NATIONAL))
    return { type: "HABILITATION_TERRITOIRE" };
  if (codes.length === 1 && codes[0]!.startsWith("REG-"))
    return { type: "REGION_ET_SES_DEPARTEMENTS", region_code: codes[0]! };
  return perimetre;
}

export function createGetPvaEnCoursTool({
  getPvaEnCoursQuery,
  getIndicateursIdentiteQuery,
  getTerritoiresIdentiteQuery,
  territoireResolver,
}: {
  getPvaEnCoursQuery: GetPvaEnCoursQuery;
  getIndicateursIdentiteQuery: GetIndicateursIdentiteQuery;
  getTerritoiresIdentiteQuery: GetTerritoiresIdentiteQuery;
  territoireResolver: TerritoireResolver;
}) {
  return ({
    territoiresAccessibles,
    chantiersAccessibles,
  }: {
    territoiresAccessibles: string[];
    chantiersAccessibles: string[];
  }) =>
    tool({
      description: `Renvoie les propositions de valeur d'avancement en cours : celles en attente de décision de la direction de projet, y compris celles dont elle a accusé réception. Les propositions acceptées, refusées ou supprimées n'en font pas partie.
Utilise-le pour les propositions à traiter ou en attente de décision, détaillées par indicateur et territoire, et pour les chantiers qui en ont : « quels chantiers ont une proposition en attente ? ».
Une région seule (« en Bretagne ») est interrogée avec ses départements : presque toutes les propositions sont départementales.
Le nombre de propositions est calculé par l'outil, au total (\`nombre_propositions\`). Le détail par chantier, indicateur et territoire est affiché à l'utilisateur dans un tableau ; tu ne le reçois pas.
- \`sans_proposition_en_cours\` : ces chantiers ou indicateurs n'ont aucune proposition en attente de décision sur ce périmètre, jamais « aucune donnée ».
- Aucune proposition (\`nombre_propositions\` à 0) : c'est la réponse définitive. Ne rappelle jamais l'outil avec les mêmes arguments et ne demande pas de précision.
- ${CONSIGNE_ACCES_REFUSE}
- \`chantiers_non_accessibles\`, \`indicateurs_non_accessibles\` : demandés mais hors du périmètre de l'utilisateur ; dis-le une seule fois, n'en dis rien d'autre.
- \`indicateurs_introuvables\` : l'identifiant n'existe pas ou n'est pas publié ; dis-le.
- Un ensemble de territoires (« la Bretagne et ses départements », « tous les départements ») : un seul appel avec le \`perimetre\` adapté.
Ne l'utilise pas pour :
- les chantiers signalés, en alerte, à surveiller → get_chantiers_signales ;
- les propositions faites sur un indicateur, passées comprises (« quelles propositions ont été faites », acceptées, refusées, quand) → get_historique_indicateur : tu ne reçois que les propositions en cours ;
- comment proposer ou traiter une proposition, qui peut l'accepter → consulter_centre_aide ;
- les valeurs d'avancement non à jour, les indicateurs à mettre à jour → get_indicateurs_a_completer.`,
      inputSchema: getPvaEnCoursInputSchema,
      execute: async (
        demande: GetPvaEnCoursInput,
      ): Promise<GetPvaEnCoursOutput> => {
        const input = {
          ...demande,
          perimetre: perimetreDesPva(demande.perimetre),
        };
        const acces = await resoudreAccesIndicateurs({
          chantierIds: input.chantier_ids,
          indicateurIds: input.indicateur_ids,
          perimetre: input.perimetre,
          territoiresAccessibles,
          chantiersAccessibles,
          territoireResolver,
          getIndicateursIdentiteQuery,
        });
        if (acces.statut === "sans_resultat") {
          return acces.champsAcces;
        }

        const jalon = getAnneeDateDeBascule(
          new Date(),
          configuration().dateBasculeAffichageValeursAnneePrecedente,
        );
        const [lignes, territoires] = await Promise.all([
          getPvaEnCoursQuery.execute({
            chantierIds: acces.chantierIds,
            territoireCodes: acces.territoireCodes,
            ...(acces.indicateurIds && { indicateurIds: acces.indicateurIds }),
            jalon,
          }),
          getTerritoiresIdentiteQuery.execute(),
        ]);

        const perimetre = libellePerimetre({
          input,
          nomsDesTerritoires: new Map(
            territoires.map(({ code, nom }) => [code, nom]),
          ),
          territoireCodes: acces.territoireCodes,
          indicateurIds: acces.indicateurIds,
          chantiersAccessibles,
        });
        const indicateursDemandes = acces.indicateurIds ?? [];
        const demandesExplicites =
          indicateursDemandes.length > 0
            ? indicateursDemandes
            : [...new Set(input.chantier_ids)].filter((chantierId) =>
                chantiersAccessibles.includes(chantierId),
              );

        return {
          resume: resumerPvaEnCours({ lignes, perimetre, demandesExplicites }),
          detail: { perimetre, lignes: lignes.map(versLignePvaDetail) },
          ...acces.champsAcces,
        };
      },
      toModelOutput: pvaEnCoursVersModele,
    });
}
