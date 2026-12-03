-- Le baromètre n'est plus produit par dbt (PR 10) : ses 4 vues bloquent les DROP COLUMN
-- sur indicateur_territoire. CASCADE n'emporte que ces vues (vérifié sur une copie de prod).
DROP SCHEMA IF EXISTS "barometre" CASCADE;

-- Tables dbt orphelines : leurs modèles ont été retirés, et dbt ne supprime pas les relations.
DROP TABLE IF EXISTS "df3"."df3_indicateur_unnest_va";
DROP TABLE IF EXISTS "raw_data"."stg_ppg_metadata__engagement";
DROP TABLE IF EXISTS "public"."indicateur_territoire_valeur_evenement_taux_avancement";

-- Colonnes mandat : remplacées par les jalons annuels. tendance, tendance_int_index et
-- *_valeur_precedente restent (encore calculées sur le mandat par dbt).
ALTER TABLE "public"."chantier_territoire"
  DROP COLUMN "taux_avancement_mandat",
  DROP COLUMN "date_taux_avancement_mandat",
  DROP COLUMN "ecart";

ALTER TABLE "public"."indicateur_territoire"
  DROP COLUMN "taux_avancement_mandat",
  DROP COLUMN "taux_avancement_mandat_proposition",
  DROP COLUMN "valeur_cible_mandat",
  DROP COLUMN "date_valeur_cible_mandat",
  DROP COLUMN "valeur_actuelle_mandat",
  DROP COLUMN "date_valeur_actuelle_mandat";
