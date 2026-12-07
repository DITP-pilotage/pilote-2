-- Section « Répartition géographique » et listes territoriales : décidées par les mailles applicables.
-- dbt produit encore ces colonnes dans chantier_identite.sql : le MERGE les ignore. La PR de nettoyage dbt les retire du modèle.
ALTER TABLE "public"."chantier_identite"
  DROP COLUMN "possede_taux_avancement_departemental",
  DROP COLUMN "possede_taux_avancement_regional",
  DROP COLUMN "possede_meteo_departemental",
  DROP COLUMN "possede_meteo_regional";
