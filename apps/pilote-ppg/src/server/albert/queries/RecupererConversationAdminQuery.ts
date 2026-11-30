import { $Enums, Prisma } from "@prisma/client";
import type { Inject } from "@/server/albert/module";
import type { PiloteUIMessage } from "@/server/albert/PiloteUIMessage";
import type { SubagentCall } from "@/server/albert/infrastructure/subagentCalls";

/** Le coût d'un tour, tel qu'il est enregistré avec lui (PIL-2084). */
export type TurnCostDetail = {
  stepCount: number;
  durationMs: number | null;
  timeToFirstOutputMs: number | null;
  modelResponseMs: number | null;
  totalInputTokens: number | null;
  totalOutputTokens: number | null;
  subagentCalls: SubagentCall[];
};

export type ConversationAdminDetail = {
  id: string;
  titre: string;
  extraitPremierMessageUser: string;
  utilisateur: {
    id: string;
    profilCode: string;
    profilNom: string;
  };
  createdAt: Date;
  updatedAt: Date;
  messages: PiloteUIMessage[];
  contexte: Record<string, unknown> | null;
  llmCalls: Array<{
    id: string;
    evaluation: $Enums.llm_call_evaluation | null;
    commentaire: string | null;
    categoriesProbleme: $Enums.llm_call_categorie_probleme[];
    createdAt: Date;
    /** `null` : le tour date d'avant l'enregistrement du coût. */
    cost: TurnCostDetail | null;
  }>;
};

type LigneDetail = {
  id: string;
  titre: string;
  messages: unknown;
  contexte: unknown;
  extrait_premier_message_user: string;
  utilisateur_id: string;
  profil_code: string;
  profil_nom: string;
  created_at: Date;
  updated_at: Date;
};

type LigneLlmCall = {
  id: string;
  evaluation: $Enums.llm_call_evaluation | null;
  commentaire: string | null;
  categories_probleme: $Enums.llm_call_categorie_probleme[];
  created_at: Date;
  step_count: number | null;
  duration_ms: number | null;
  time_to_first_output_ms: number | null;
  model_response_ms: number | null;
  total_input_tokens: number | null;
  total_output_tokens: number | null;
  subagent_calls: SubagentCall[] | null;
};

const costOf = (row: LigneLlmCall): TurnCostDetail | null =>
  row.step_count === null
    ? null
    : {
        stepCount: row.step_count,
        durationMs: row.duration_ms,
        timeToFirstOutputMs: row.time_to_first_output_ms,
        modelResponseMs: row.model_response_ms,
        totalInputTokens: row.total_input_tokens,
        totalOutputTokens: row.total_output_tokens,
        subagentCalls: row.subagent_calls ?? [],
      };

export class RecupererConversationAdminQuery {
  constructor(private readonly deps: Inject<"prisma">) {}

  async run(params: { id: string }): Promise<ConversationAdminDetail | null> {
    const db = this.deps.prisma.getInstance();

    const lignes = await db.$queryRaw<LigneDetail[]>(Prisma.sql`
      SELECT
        c.id,
        c.titre,
        c.messages,
        c.contexte,
        COALESCE(
          SUBSTRING((c.messages->0->'parts'->0->>'text'), 1, 160),
          ''
        ) AS extrait_premier_message_user,
        u.id AS utilisateur_id,
        p.code AS profil_code,
        p.nom AS profil_nom,
        c.created_at,
        c.updated_at
      FROM chat_conversation c
      INNER JOIN utilisateur u ON u.id = c.utilisateur_id
      INNER JOIN profil p ON p.code = u.profil_code
      WHERE c.id = ${params.id}::uuid
      LIMIT 1
    `);

    if (lignes.length === 0) return null;
    const ligne = lignes[0];

    const llmCallsLignes = await db.$queryRaw<LigneLlmCall[]>(Prisma.sql`
      SELECT
        id, evaluation, commentaire, categories_probleme, created_at,
        step_count, duration_ms, time_to_first_output_ms, model_response_ms,
        total_input_tokens, total_output_tokens, subagent_calls
      FROM llm_calls
      WHERE chat_id = ${params.id}::text
      ORDER BY created_at ASC
    `);

    return {
      id: ligne.id,
      titre: ligne.titre,
      extraitPremierMessageUser: ligne.extrait_premier_message_user,
      utilisateur: {
        id: ligne.utilisateur_id,
        profilCode: ligne.profil_code,
        profilNom: ligne.profil_nom,
      },
      createdAt: ligne.created_at,
      updatedAt: ligne.updated_at,
      messages: ligne.messages as unknown as PiloteUIMessage[],
      contexte: ligne.contexte as Record<string, unknown> | null,
      llmCalls: llmCallsLignes.map((row) => ({
        id: row.id,
        evaluation: row.evaluation,
        commentaire: row.commentaire,
        categoriesProbleme: row.categories_probleme,
        createdAt: row.created_at,
        cost: costOf(row),
      })),
    };
  }
}
