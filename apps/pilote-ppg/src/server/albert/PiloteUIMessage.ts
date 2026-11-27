import type {
  EncartChantierOutput,
  EncartTerritorialOutput,
} from "@/server/albert/tools/encart";
import { redigerSyntheseTerritoireInputSchema } from "@/server/albert/tools/redigerSyntheseTerritoire";
import { redigerComparaisonTerritoiresInputSchema } from "@/server/albert/tools/redigerComparaisonTerritoires";
import { redigerSyntheseChantierInputSchema } from "@/server/albert/tools/redigerSyntheseChantier";
import { getPersonnesInputSchema } from "@/server/albert/tools/getPersonnes";
import type { GetPersonnesOutput } from "@/server/albert/tools/sortiePersonnes";
import type { UIDataTypes, UIMessage } from "ai";
import type { z } from "zod";
import {
  clarifyWithChoicesInputSchema,
  type ClarifyWithChoicesOutput,
} from "@/server/albert/tools/clarifyWithChoices";
import {
  proposerSuitesInputSchema,
  type ProposerSuitesOutput,
} from "@/server/albert/tools/proposerSuites";
import {
  createDashboardInputSchema,
  type CreateDashboardOutput,
} from "@/server/albert/tools/createDashboard";
import {
  getTauxAvancementTerritoireInputSchema,
  type GetTauxAvancementTerritoireOutput,
} from "@/server/albert/tools/getTauxAvancementTerritoire";
import {
  getChantiersInputSchema,
  type GetChantiersToolOutput,
} from "@/server/albert/tools/getChantiers";
import {
  getChantierIndicateursInputSchema,
  type GetChantierIndicateursOutput,
} from "@/server/albert/tools/getChantierIndicateurs";
import {
  getChantierCommentairesInputSchema,
  type GetChantierCommentairesOutput,
} from "@/server/albert/tools/getChantierCommentaires";
import {
  getChantierObjectifsInputSchema,
  type GetChantierObjectifsOutput,
} from "@/server/albert/tools/getChantierObjectifs";
import {
  searchChantiersInputSchema,
  type SearchChantiersOutput,
} from "@/server/albert/tools/searchChantiers";
import {
  searchIndicateursInputSchema,
  type SearchIndicateursOutput,
} from "@/server/albert/tools/searchIndicateurs";
import {
  searchTerritoiresInputSchema,
  type SearchTerritoiresOutput,
} from "@/server/albert/tools/searchTerritoires";
import {
  getChantiersSignalesInputSchema,
  type GetChantiersSignalesOutput,
} from "@/server/albert/tools/getChantiersSignales";
import { getIndicateursACompleterInputSchema } from "@/server/albert/tools/getIndicateursACompleter";
import type { GetIndicateursACompleterOutput } from "@/server/albert/tools/sortieIndicateursACompleter";
import { getPvaEnCoursInputSchema } from "@/server/albert/tools/getPvaEnCours";
import type { GetPvaEnCoursOutput } from "@/server/albert/tools/sortiePvaEnCours";
import {
  getEvolutionIndicateurInputSchema,
  type GetEvolutionIndicateurOutput,
} from "@/server/albert/tools/getEvolutionIndicateur";
import {
  getHistoriqueIndicateurInputSchema,
  type GetHistoriqueIndicateurOutput,
} from "@/server/albert/tools/getHistoriqueIndicateur";
import {
  consulterCentreAideInputSchema,
  type ConsulterCentreAideOutput,
} from "@/server/albert/tools/consulterCentreAide";

export type PiloteUITools = {
  clarify_with_choices: {
    input: z.input<typeof clarifyWithChoicesInputSchema>;
    output: ClarifyWithChoicesOutput;
  };
  proposer_suites: {
    input: z.input<typeof proposerSuitesInputSchema>;
    output: ProposerSuitesOutput;
  };
  get_taux_avancement_territoire: {
    input: z.input<typeof getTauxAvancementTerritoireInputSchema>;
    output: GetTauxAvancementTerritoireOutput;
  };
  get_chantiers: {
    input: z.input<typeof getChantiersInputSchema>;
    output: GetChantiersToolOutput;
  };
  get_indicateurs: {
    input: z.input<typeof getChantierIndicateursInputSchema>;
    output: GetChantierIndicateursOutput;
  };
  get_chantier_commentaires: {
    input: z.input<typeof getChantierCommentairesInputSchema>;
    output: GetChantierCommentairesOutput;
  };
  get_chantier_objectifs: {
    input: z.input<typeof getChantierObjectifsInputSchema>;
    output: GetChantierObjectifsOutput;
  };
  get_personnes: {
    input: z.input<typeof getPersonnesInputSchema>;
    output: GetPersonnesOutput;
  };
  get_chantiers_signales: {
    input: z.input<typeof getChantiersSignalesInputSchema>;
    output: GetChantiersSignalesOutput;
  };
  get_indicateurs_a_completer: {
    input: z.input<typeof getIndicateursACompleterInputSchema>;
    output: GetIndicateursACompleterOutput;
  };
  get_propositions_en_cours: {
    input: z.input<typeof getPvaEnCoursInputSchema>;
    output: GetPvaEnCoursOutput;
  };
  get_evolution_indicateur: {
    input: z.input<typeof getEvolutionIndicateurInputSchema>;
    output: GetEvolutionIndicateurOutput;
  };
  get_historique_indicateur: {
    input: z.input<typeof getHistoriqueIndicateurInputSchema>;
    output: GetHistoriqueIndicateurOutput;
  };
  search_chantiers: {
    input: z.input<typeof searchChantiersInputSchema>;
    output: SearchChantiersOutput;
  };
  search_indicateurs: {
    input: z.input<typeof searchIndicateursInputSchema>;
    output: SearchIndicateursOutput;
  };
  search_territoires: {
    input: z.input<typeof searchTerritoiresInputSchema>;
    output: SearchTerritoiresOutput;
  };
  consulter_centre_aide: {
    input: z.input<typeof consulterCentreAideInputSchema>;
    output: ConsulterCentreAideOutput;
  };
  create_dashboard: {
    input: z.input<typeof createDashboardInputSchema>;
    output: CreateDashboardOutput;
  };
  rediger_synthese_territoire: {
    input: z.input<typeof redigerSyntheseTerritoireInputSchema>;
    output: EncartTerritorialOutput;
  };
  rediger_comparaison_territoires: {
    input: z.input<typeof redigerComparaisonTerritoiresInputSchema>;
    output: EncartTerritorialOutput;
  };
  rediger_synthese_chantier: {
    input: z.input<typeof redigerSyntheseChantierInputSchema>;
    output: EncartChantierOutput;
  };
};

export type PiloteMessageMetadata = {
  llmCallId?: string;
  /** La réponse a atteint le plafond de tokens de l'agent et s'arrête net. */
  truncated?: true;
};

export type PiloteUIMessage = UIMessage<
  PiloteMessageMetadata,
  UIDataTypes,
  PiloteUITools
>;
