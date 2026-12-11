-- Une ligne par connexion réussie, pour l'audit de sécurité (qui s'est connecté,
-- quand, avec quel fournisseur d'identité) et le suivi de l'adoption de
-- ProConnect (PIL-2103). Pas de durée de conservation : les lignes d'un compte
-- disparaissent avec lui.
CREATE TABLE "public"."historique_connexion" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "utilisateur_id" UUID NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "provider" TEXT NOT NULL,

    CONSTRAINT "historique_connexion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "historique_connexion_utilisateur_id_date_idx" ON "public"."historique_connexion"("utilisateur_id", "date");

ALTER TABLE "public"."historique_connexion" ADD CONSTRAINT "historique_connexion_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "public"."utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;
