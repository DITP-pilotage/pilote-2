-- Date à laquelle l'utilisateur a accepté le contrat de participation de l'assistant IA
-- (« Je participe » dans la modale d'accueil). Vide tant qu'il ne l'a pas vue.
ALTER TABLE "public"."utilisateur" ADD COLUMN "date_participation_assistant" TIMESTAMP(3);
