-- Le coût réel d'un tour de l'assistant (PIL-2084). `input_tokens` et `output_tokens`
-- gardent leur sens : la dernière étape du tour. Colonnes facultatives : les lignes
-- antérieures à la migration restent vides.
ALTER TABLE "llm_calls"
    ADD COLUMN "total_input_tokens" INTEGER,
    ADD COLUMN "total_output_tokens" INTEGER,
    ADD COLUMN "step_count" INTEGER,
    ADD COLUMN "duration_ms" INTEGER,
    ADD COLUMN "time_to_first_output_ms" INTEGER,
    ADD COLUMN "model_response_ms" INTEGER,
    ADD COLUMN "subagent_calls" JSONB;
