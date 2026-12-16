-- Une ligne par mesure de la sonde Albert (PIL-2122) : la durée d'une question
-- fixe posée à l'API toutes les 30 minutes, et l'état du service qui en résulte.
-- Pas de purge : 48 lignes par jour, aucune donnée personnelle.
CREATE TYPE "public"."sonde_albert_status" AS ENUM ('NORMAL', 'PERTURBE');

CREATE TABLE "public"."mesure_sonde_albert" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "model" TEXT NOT NULL,
    "duration_ms" INTEGER,
    "time_to_first_output_ms" INTEGER,
    "output_tokens" INTEGER,
    "failure_reason" TEXT,
    "reference_ms" INTEGER,
    "status" "public"."sonde_albert_status" NOT NULL,

    CONSTRAINT "mesure_sonde_albert_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "mesure_sonde_albert_created_at_idx" ON "public"."mesure_sonde_albert"("created_at");
