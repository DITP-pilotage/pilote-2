-- Tendance : calculée par dbt pour chaque jalon (dernière évolution), et non plus sur le mandat.
ALTER TABLE "public"."chantier_territoire_jalon"
  ADD COLUMN "taux_avancement_precedent" DOUBLE PRECISION,
  ADD COLUMN "date_taux_avancement_precedent" DATE,
  ADD COLUMN "tendance" "public"."type_tendance";

-- chantier_territoire.sql ne les produit plus (même PR) : le datajob part juste après l'appli, dans la même heure.
ALTER TABLE "public"."chantier_territoire"
  DROP COLUMN "tendance",
  DROP COLUMN "tendance_int_index",
  DROP COLUMN "taux_avancement_mandat_valeur_precedente",
  DROP COLUMN "date_taux_avancement_mandat_valeur_precedente";
