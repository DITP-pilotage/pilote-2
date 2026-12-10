-- Colonnes mandat : remplacées par les jalons annuels. tendance, tendance_int_index et
-- *_valeur_precedente restent (encore calculées sur le mandat par dbt).

-- Baromètre : retiré du dbt (#2863). Ses vues ne sont pas des objets Prisma, mais
-- barometre.tous_indicateurs lit indicateur_territoire.* et bloque les DROP COLUMN ci-dessous.
-- IF EXISTS : le schéma est déjà absent des bases créées par les migrations seules, ou nettoyées par
-- scripts/migration/20261208-supprime-barometre.sql. Le CASCADE n'emporte que les vues du schéma
-- (vérifié sur une copie de prod).
DROP SCHEMA IF EXISTS "barometre" CASCADE;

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
