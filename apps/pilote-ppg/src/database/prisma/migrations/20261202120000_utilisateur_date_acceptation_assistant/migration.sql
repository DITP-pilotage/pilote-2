-- Date à laquelle l'utilisateur a accepté les conditions de l'expérimentation de
-- l'assistant IA, en cliquant sur « Je participe » dans la modale d'accueil. Ne
-- concerne pas l'accès à l'assistant, géré par albert_access_profil et
-- albert_access_utilisateur. Vide tant qu'il n'a pas accepté.
ALTER TABLE "public"."utilisateur" ADD COLUMN "date_acceptation_assistant" TIMESTAMP(3);
