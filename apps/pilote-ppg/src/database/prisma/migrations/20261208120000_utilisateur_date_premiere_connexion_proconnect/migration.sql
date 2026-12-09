-- Date de la première connexion réussie avec ProConnect, pour repérer les
-- comptes qui ne l'ont jamais utilisé et suivre l'adoption (PIL-2018). Vide tant
-- que l'utilisateur ne s'est pas connecté avec ProConnect ; une connexion
-- Keycloak ne la modifie pas. Pas de reprise : ProConnect n'est pas encore
-- ouvert en production, tous les comptes partent de « jamais utilisé ».
ALTER TABLE "public"."utilisateur" ADD COLUMN "date_premiere_connexion_proconnect" TIMESTAMP(3);
