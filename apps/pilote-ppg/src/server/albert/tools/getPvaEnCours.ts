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
  maillesDesTerritoires,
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
 * Aucune PVA n'existe au national : « en France » désigne alors tous les
 * territoires, plutôt qu'une réponse vide que le modèle prendrait pour définitive.
 */
function perimetreDesPva(
  perimetre: GetPvaEnCoursInput["perimetre"],
): GetPvaEnCoursInput["perimetre"] {
  return perimetre.type === "SELECTION" &&
    perimetre.territoire_codes.every((code) => code === TERRITOIRE_NATIONAL)
    ? { type: "TOUS_TERRITOIRES" }
    : perimetre;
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
      description: `Renvoie les propositions de valeur d'avancement (PVA) en cours : celles en attente de décision de la direction de projet, y compris celles dont elle a accusé réception. Les propositions acceptées, refusées ou supprimées n'en font pas partie.
Utilise-le pour les PVA elles-mêmes, à traiter ou en attente de décision, détaillées par indicateur et territoire.
Les nombres sont calculés par l'outil : \`nombre_pva\` (total), \`dont_reception_accusee\`, \`nombre_pva\` par chantier, et par indicateur le nombre de PVA par maille.
- Rédaction :
  - cite le périmètre interrogé (\`perimetre\`) ;
  - présente les PVA par chantier puis par indicateur, avec les nombres par maille ;
  - cite les totaux fournis, n'en calcule jamais toi-même ;
  - sur un seul territoire interrogé, dis sur quels chantiers et indicateurs il a des PVA en cours, sans nombre de territoires ;
  - quand il y a au moins une PVA, termine par une phrase qui introduit le tableau du détail affiché sous la réponse ;
  - valeurs, dates, motifs, sources, auteurs, noms de territoires : tu ne les reçois pas, renvoie au tableau ; n'en invente jamais.
- \`sans_pva_en_cours\` : ces chantiers ou indicateurs n'ont aucune PVA en attente de décision sur ce périmètre, jamais « aucune donnée ».
- Une maille à 0 : aucune PVA en cours sur cette maille.
- Liste vide : c'est la réponse définitive. Ne rappelle jamais l'outil avec les mêmes arguments et ne demande pas de précision.
- ${CONSIGNE_ACCES_REFUSE}
- \`chantiers_non_accessibles\`, \`indicateurs_non_accessibles\` : demandés mais hors du périmètre de l'utilisateur ; dis-le une seule fois, n'en dis rien d'autre.
- \`indicateurs_introuvables\` : l'identifiant n'existe pas ou n'est pas publié ; dis-le.
- Un ensemble de territoires (« la Bretagne et ses départements », « tous les départements ») : un seul appel avec le \`perimetre\` adapté.
Ne l'utilise pas pour :
- une question dont l'objet est des chantiers (« quels chantiers ont des PVA ? », « quels chantiers ont une proposition en attente ? »), les chantiers signalés → get_chantiers_signales, même si elle dit « en attente » ;
- les propositions faites sur un indicateur, passées comprises (« quelles propositions ont été faites », acceptées, refusées, quand) → get_historique_indicateur : tu ne reçois que les PVA en cours ;
- comment proposer ou traiter une PVA, qui peut l'accepter → consulter_centre_aide ;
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
          resume: resumerPvaEnCours({
            lignes,
            mailles: maillesDesTerritoires({
              territoireCodes: acces.territoireCodes,
              territoires,
            }),
            perimetre,
            unSeulTerritoire: acces.territoireCodes.length === 1,
            demandesExplicites,
          }),
          detail: { perimetre, lignes: lignes.map(versLignePvaDetail) },
          ...acces.champsAcces,
        };
      },
      toModelOutput: pvaEnCoursVersModele,
    });
}
