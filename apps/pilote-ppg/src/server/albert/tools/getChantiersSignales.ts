import { tool } from "ai";
import { z } from "zod";
import { chantierIdsSchema } from "@/server/albert/tools/chantierId";
import { $Enums } from "@prisma/client";
import type {
  GetChantiersSignalesDetailQuery,
  ChantierSignale,
} from "@/server/chantiers/infrastructure/queries/GetChantiersSignalesDetailQuery";
import {
  TYPES_ALERTE_CHANTIER,
  type TypeAlerteChantier,
} from "@/server/chantiers/app/contrats/TypeAlerteChantier";
import { territoireCodeVersMailleCodeInsee } from "@/server/utils/territoires";
import { configuration } from "@/config";
import { getAnneeDateDeBascule } from "@/components/_commons/IndicateursChantier/Bloc/ValeurEtDate/getAnneeDateDeBascule";
import {
  libelleCategorieSignalement,
  libelleNiveauDeConfiance,
} from "@/server/albert/tools/libelles";

/**
 * Sans elle, le modèle ne propose que rarement le détail des PVA en suite.
 * Bornée à la réponse : la sortie est rejouée aux tours suivants.
 */
export const CONSIGNE_SUITE_PVA =
  "Pour cette réponse : des chantiers sont signalés pour une proposition de valeur d'avancement ; avec proposer_suites, propose en premier le détail de leurs propositions de valeur d'avancement en cours, s'il n'est pas déjà affiché.";

const TYPES_ALERTE_PAR_MAILLE: Record<$Enums.Maille, TypeAlerteChantier[]> = {
  NAT: [
    "estEnAlerteTauxAvancementNonCalculé",
    "estEnAlerteAbscenceTauxAvancementDepartemental",
    "estEnAlerteMétéoNonRenseignée",
    "estEnAlertePossedePropositionsValeurAvancement",
  ],
  REG: [
    "estEnAlerteÉcart",
    "estEnAlerteBaisse",
    "estEnAlerteMétéoNonRenseignée",
    "estEnAlertePossedePropositionsValeurAvancement",
  ],
  DEPT: [
    "estEnAlerteÉcart",
    "estEnAlerteBaisse",
    "estEnAlerteMétéoNonRenseignée",
    "estEnAlertePossedePropositionsValeurAvancement",
  ],
};

export const getChantiersSignalesInputSchema = z.object({
  territoire_code: z
    .string()
    .describe(
      "Code du territoire (ex: NAT-FR, REG-11, DEPT-75). Un seul territoire par appel, pas de sous-territoires.",
    ),
  categories: z
    .array(z.enum(TYPES_ALERTE_CHANTIER))
    .optional()
    .describe(
      "Catégories de signalement demandées. Absent = toutes les catégories applicables à la maille du territoire interrogé.",
    ),
  chantier_ids: chantierIdsSchema
    .optional()
    .describe(
      "Identifiants de chantiers (ex: ['CH-001', 'CH-042']). Si fourni, restreint la recherche à ces chantiers.",
    ),
});

type GetChantiersSignalesInput = z.infer<
  typeof getChantiersSignalesInputSchema
>;

/** Un chantier signalé tel que l'outil le renvoie : des libellés (PIL-1900, D1). */
export type ChantierSignaleRenvoye = {
  id: string;
  nom: string;
  ecart: number | null;
  niveau_de_confiance: string | null;
  categories: string[];
};

export type GetChantiersSignalesOutput = {
  resultats: ChantierSignaleRenvoye[];
  acces_refuse?: boolean;
  categories_non_applicables: string[];
  consigne?: string;
};

function renvoyerChantierSignale({
  id,
  nom,
  ecart,
  meteo,
  typesAlerte,
}: ChantierSignale): ChantierSignaleRenvoye {
  return {
    id,
    nom,
    ecart,
    niveau_de_confiance: libelleNiveauDeConfiance({ meteo }),
    categories: typesAlerte.map((categorie) =>
      libelleCategorieSignalement({ categorie }),
    ),
  };
}

export function createGetChantiersSignalesTool({
  getChantiersSignalesDetailQuery,
}: {
  getChantiersSignalesDetailQuery: GetChantiersSignalesDetailQuery;
}) {
  return ({
    territoiresAccessibles,
    chantiersAccessibles,
  }: {
    territoiresAccessibles: string[];
    chantiersAccessibles: string[];
  }) => {
    return tool({
      description: `Renvoie les chantiers signalés d'un territoire, au jalon en cours seulement, avec leurs catégories d'alerte (en libellés), leur écart et leur niveau de confiance.
Catégories (code à passer en entrée → libellé renvoyé) :
- "estEnAlerteÉcart" → Retard par rapport à la médiane
- "estEnAlerteBaisse" → Tendance en baisse
- "estEnAlerteTauxAvancementNonCalculé" → Taux d'avancement non calculé
- "estEnAlerteAbscenceTauxAvancementDepartemental" → Absence de taux d'avancement départemental
- "estEnAlerteMétéoNonRenseignée" → Météo et synthèse non renseignées
- "estEnAlertePossedePropositionsValeurAvancement" → Proposition de valeur d'avancement
Catégories applicables : au national, les quatre dernières ; en région et en département, toutes sauf les deux catégories sur le taux d'avancement.
- Sans \`categories\` : toutes les catégories applicables à la maille.
- \`acces_refuse\` : l'utilisateur n'a pas accès à ce territoire ou à aucun des chantiers demandés.
- \`categories_non_applicables\` : catégories demandées qui ne s'appliquent pas à la maille du territoire ; ce n'est pas une absence de résultat.
Un seul territoire par appel, sans ses sous-territoires.
Utilise-le pour : « quels chantiers sont signalés ? », « en alerte », plusieurs catégories à la fois, une catégorie sans équivalent dans get_chantiers, dont « sans synthèse renseignée » ou « niveau de confiance non renseigné » ("estEnAlerteMétéoNonRenseignée") : PILOTE calcule ce signalement, ne le déduis pas de get_chantiers.
Exemple : « en retard ou sans synthèse renseignée » → cet outil avec "estEnAlerteÉcart" et "estEnAlerteMétéoNonRenseignée", sans appeler get_chantiers en plus.
Ne l'utilise pas pour :
- le seul retard par rapport à la médiane ou la seule tendance en baisse → get_chantiers (view "en_retard" ou tendance "BAISSE") ;
- les chantiers qui ont une proposition de valeur d'avancement en attente, le détail des propositions par indicateur ou par territoire, les propositions à traiter → get_propositions_en_cours.`,
      inputSchema: getChantiersSignalesInputSchema,
      execute: async (
        input: GetChantiersSignalesInput,
      ): Promise<GetChantiersSignalesOutput> => {
        if (!territoiresAccessibles.includes(input.territoire_code)) {
          return {
            resultats: [],
            categories_non_applicables: [],
            acces_refuse: true,
          };
        }

        const chantierIdsFiltrants =
          input.chantier_ids && input.chantier_ids.length > 0
            ? input.chantier_ids
            : undefined;

        const filteredChantierIds = chantierIdsFiltrants?.filter((id) =>
          chantiersAccessibles.includes(id),
        );

        if (filteredChantierIds && filteredChantierIds.length === 0) {
          return {
            resultats: [],
            categories_non_applicables: [],
            acces_refuse: true,
          };
        }

        const { maille } = territoireCodeVersMailleCodeInsee(
          input.territoire_code,
        );
        const typesAlerteApplicables = TYPES_ALERTE_PAR_MAILLE[maille] ?? [];
        const typesAlerteDemandes = input.categories ?? typesAlerteApplicables;

        const typesAlerteAInterroger = typesAlerteDemandes.filter(
          (typeAlerte) => typesAlerteApplicables.includes(typeAlerte),
        );
        const typesAlerteNonApplicables = typesAlerteDemandes.filter(
          (typeAlerte) => !typesAlerteApplicables.includes(typeAlerte),
        );

        const jalonEnCours = getAnneeDateDeBascule(
          new Date(),
          configuration().dateBasculeAffichageValeursAnneePrecedente,
        );

        const resultats =
          typesAlerteAInterroger.length === 0
            ? []
            : await getChantiersSignalesDetailQuery.execute({
                territoireCode: input.territoire_code,
                jalon: jalonEnCours,
                chantierIds: filteredChantierIds ?? chantiersAccessibles,
                typesAlerte: typesAlerteAInterroger,
              });

        return {
          resultats: resultats.map(renvoyerChantierSignale),
          categories_non_applicables: typesAlerteNonApplicables.map(
            (categorie) => libelleCategorieSignalement({ categorie }),
          ),
          ...(resultats.some(({ typesAlerte }) =>
            typesAlerte.includes(
              "estEnAlertePossedePropositionsValeurAvancement",
            ),
          ) && { consigne: CONSIGNE_SUITE_PVA }),
        };
      },
    });
  };
}
