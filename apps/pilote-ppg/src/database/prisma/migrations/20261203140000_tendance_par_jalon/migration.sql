-- Tendance : calculée par dbt pour chaque jalon (dernière évolution), et non plus sur le mandat.
ALTER TABLE "public"."chantier_territoire_jalon"
  ADD COLUMN "taux_avancement_precedent" DOUBLE PRECISION,
  ADD COLUMN "date_taux_avancement_precedent" DATE,
  ADD COLUMN "tendance" "public"."type_tendance";

-- dbt produit encore ces colonnes dans chantier_territoire.sql : le MERGE les ignore. La PR 12 les retire du modèle.
ALTER TABLE "public"."chantier_territoire"
  DROP COLUMN "tendance",
  DROP COLUMN "tendance_int_index",
  DROP COLUMN "taux_avancement_mandat_valeur_precedente",
  DROP COLUMN "date_taux_avancement_mandat_valeur_precedente";
