-- Colonnes mandat : remplacées par les jalons annuels. tendance, tendance_int_index et
-- *_valeur_precedente restent (encore calculées sur le mandat par dbt).

-- Relations dbt orphelines, retirées du dbt (#2863) : le schéma barometre, df3_indicateur_unnest_va
-- et stg_ppg_metadata__engagement. dbt ne supprime pas les relations des modèles retirés.
-- barometre.tous_indicateurs lit indicateur_territoire.* et bloque les DROP COLUMN ci-dessous.
-- IF EXISTS : ces relations sont absentes des bases créées par les seules migrations. Le CASCADE du
-- schéma n'emporte que ses vues (vérifié sur une copie de prod). Les tables n'ont pas de CASCADE :
-- une dépendance inconnue fait échouer la migration sans rien supprimer.
DROP SCHEMA IF EXISTS "barometre" CASCADE;
DROP TABLE IF EXISTS "df3"."df3_indicateur_unnest_va";
DROP TABLE IF EXISTS "raw_data"."stg_ppg_metadata__engagement";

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
