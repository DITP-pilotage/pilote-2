import { tool, type JSONValue, type ModelMessage } from "ai";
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
import {
  suitesEligibles,
  type Suite,
} from "@/server/albert/tools/proposerSuites";
import type {
  GetTerritoiresIdentiteQuery,
  TerritoireIdentiteResult,
} from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";

const CATEGORIE_PVA: TypeAlerteChantier =
  "estEnAlertePossedePropositionsValeurAvancement";

export const CONSIGNE_SUITE_PVA =
  "Une suite vers le détail des PVA en cours est affichée par l'interface : ne la propose pas toi-même.";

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
  /** Affichée par l'interface en premier bouton, jamais lue par le modèle. */
  suite_pva?: Suite;
};

/** Le périmètre du signalement, que la suite reprend pour que les nombres portent sur les mêmes territoires. */
function libelleSuitePva({
  territoire,
  chantierIds,
}: {
  territoire: TerritoireIdentiteResult;
  chantierIds: string[] | undefined;
}): string {
  const perimetre = {
    NAT: "toutes les régions et tous les départements",
    REG: `${territoire.nom} (${territoire.code}) et ses départements`,
    DEPT: `${territoire.nom} (${territoire.code})`,
  }[territoire.maille];
  const chantiers =
    chantierIds && chantierIds.length > 0
      ? ` des chantiers ${chantierIds.join(", ")}`
      : "";
  return `Détaille les PVA en cours par indicateur${chantiers} : ${perimetre}`;
}

export function chantiersSignalesVersModele({
  output,
}: {
  output: GetChantiersSignalesOutput;
}): { type: "json"; value: JSONValue } {
  const { suite_pva, ...reste } = output;
  return {
    type: "json",
    value: suite_pva ? { ...reste, consigne_suite: CONSIGNE_SUITE_PVA } : reste,
  };
}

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
  getTerritoiresIdentiteQuery,
}: {
  getChantiersSignalesDetailQuery: GetChantiersSignalesDetailQuery;
  getTerritoiresIdentiteQuery: GetTerritoiresIdentiteQuery;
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
- les chantiers qui ont des PVA (« quels chantiers ont des PVA ? »), le détail des PVA par indicateur ou par territoire, les PVA à traiter → get_pva_en_cours.`,
      inputSchema: getChantiersSignalesInputSchema,
      execute: async (
        input: GetChantiersSignalesInput,
        { messages }: { messages: ModelMessage[] },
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

        // La requête ne renvoie que les catégories interrogées : un chantier
        // signalé pour une PVA suppose que la demande les incluait (toutes
        // les catégories, ou une liste qui les contient).
        const suitePva = await construireSuitePva({
          avecPva: resultats.some((resultat) =>
            resultat.typesAlerte.includes(CATEGORIE_PVA),
          ),
          territoireCode: input.territoire_code,
          chantierIds: filteredChantierIds,
        });
        const [suiteEligible] = suitePva
          ? suitesEligibles({ suites: [suitePva], messages })
          : [];

        return {
          resultats: resultats.map(renvoyerChantierSignale),
          categories_non_applicables: typesAlerteNonApplicables.map(
            (categorie) => libelleCategorieSignalement({ categorie }),
          ),
          ...(suiteEligible && { suite_pva: suiteEligible }),
        };
      },
      toModelOutput: chantiersSignalesVersModele,
    });

    async function construireSuitePva({
      avecPva,
      territoireCode,
      chantierIds,
    }: {
      avecPva: boolean;
      territoireCode: string;
      chantierIds: string[] | undefined;
    }): Promise<Suite | undefined> {
      if (!avecPva) return undefined;
      const territoire = (await getTerritoiresIdentiteQuery.execute()).find(
        ({ code }) => code === territoireCode,
      );
      return territoire
        ? { label: libelleSuitePva({ territoire, chantierIds }) }
        : undefined;
    }
  };
}
