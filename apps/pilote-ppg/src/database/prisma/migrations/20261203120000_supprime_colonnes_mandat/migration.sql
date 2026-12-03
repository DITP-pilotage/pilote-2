-- Colonnes mandat : remplacées par les jalons annuels. tendance, tendance_int_index et
-- *_valeur_precedente restent (encore calculées sur le mandat par dbt).
--
-- Prérequis : scripts/migration/20261208-supprime-barometre.sql lancé sur la base. Sinon la vue
-- barometre.tous_indicateurs bloque le premier ALTER TABLE, et la migration échoue avant toute
-- suppression.
ALTER TABLE "public"."indicateur_territoire"
  DROP COLUMN "taux_avancement_mandat",
  DROP COLUMN "taux_avancement_mandat_proposition",
  DROP COLUMN "valeur_cible_mandat",
  DROP COLUMN "date_valeur_cible_mandat",
  DROP COLUMN "valeur_actuelle_mandat",
  DROP COLUMN "date_valeur_actuelle_mandat";

ALTER TABLE "public"."chantier_territoire"
  DROP COLUMN "taux_avancement_mandat",
  DROP COLUMN "date_taux_avancement_mandat",
  DROP COLUMN "ecart";
