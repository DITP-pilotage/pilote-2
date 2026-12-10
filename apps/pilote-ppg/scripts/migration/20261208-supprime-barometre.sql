-- Supprime les relations du baromètre, retiré du dbt. dbt ne supprime pas les relations des
-- modèles retirés, et ce ne sont pas des objets Prisma : d'où ce script à usage unique.
--
-- À lancer sur chaque environnement, après le déploiement du datajob sans baromètre, sinon le run
-- horaire le recrée. La migration Prisma 20261210140000_supprime_colonnes_mandat supprime aussi le
-- schéma barometre, qui bloquait ses DROP COLUMN : ce script n'est plus un prérequis pour elle.
--
-- Rejouable. Le CASCADE du schéma n'emporte que ses vues (vérifié sur une copie de prod). Les
-- tables n'ont pas de CASCADE : une dépendance inconnue fait échouer le script sans rien supprimer.
BEGIN;

DROP SCHEMA IF EXISTS "barometre" CASCADE;

DROP TABLE IF EXISTS "df3"."df3_indicateur_unnest_va";
DROP TABLE IF EXISTS "raw_data"."stg_ppg_metadata__engagement";

COMMIT;
