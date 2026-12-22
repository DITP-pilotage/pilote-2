-- Supprime les relations de la chaîne de calcul du mandat, retirée du dbt. dbt ne supprime pas les
-- relations des modèles retirés, et ce ne sont pas des objets Prisma : d'où ce script à usage unique.
--
-- À lancer sur chaque environnement après le déploiement du datajob sans la chaîne mandat. Avant,
-- chaque run horaire de l'ancien datajob les recrée. Loin de :00, pour ne pas attendre les verrous
-- du run horaire.
--
-- Rejouable. Rien hors de df3 n'en dépend (vérifié sur une copie de prod). Sans CASCADE, un
-- dépendant inconnu fait échouer le script sans rien supprimer.
BEGIN;

-- Vues, des dépendantes vers leurs parents
DROP VIEW IF EXISTS "df3"."get_last_vacg_tous_jalons";
DROP VIEW IF EXISTS "df3"."get_last_vacg_jalon_nofill";
DROP VIEW IF EXISTS "df3"."compute_vacg";
DROP VIEW IF EXISTS "df3"."get_vcg";
DROP VIEW IF EXISTS "df3"."compute_vacp";
DROP VIEW IF EXISTS "df3"."get_max_date_vaca_ch";

-- Tables
DROP TABLE IF EXISTS "df3"."compute_ta_ch";
DROP TABLE IF EXISTS "df3"."get_last_vacg_jalon";
DROP TABLE IF EXISTS "df3"."merge_computed_values_jalon";

COMMIT;
