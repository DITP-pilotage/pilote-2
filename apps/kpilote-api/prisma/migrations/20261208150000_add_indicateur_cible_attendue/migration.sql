-- Les indicateurs existants attendent une cible : l'écran les présentait déjà ainsi.
-- AlterTable
ALTER TABLE "indicateur" ADD COLUMN "cible_attendue" BOOLEAN NOT NULL DEFAULT true;
