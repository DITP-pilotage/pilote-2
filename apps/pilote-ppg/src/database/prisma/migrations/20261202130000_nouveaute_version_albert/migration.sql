-- Version de l'assistant IA (Albert) publiée avec une nouveauté. Facultative : seules
-- les nouveautés qui livrent des corrections de l'assistant l'incrémentent. L'assistant
-- affiche la dernière version renseignée.
ALTER TABLE "public"."nouveaute" ADD COLUMN "version_albert" TEXT;
