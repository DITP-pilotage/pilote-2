-- Codes envoyés par e-mail à l'ouverture d'une session via Keycloak (PIL-2017).
-- Seule l'empreinte du code est conservée, jamais le code lui-même.
CREATE TABLE "code_verification_connexion" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "session_id" UUID NOT NULL,
    "utilisateur_id" UUID NOT NULL,
    "empreinte" TEXT NOT NULL,
    "date_envoi" TIMESTAMPTZ NOT NULL,
    "date_expiration" TIMESTAMPTZ NOT NULL,
    "nombre_tentatives" INTEGER NOT NULL DEFAULT 0,
    "date_validation" TIMESTAMPTZ,

    CONSTRAINT "code_verification_connexion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "code_verification_connexion_session_id_idx" ON "code_verification_connexion"("session_id");

ALTER TABLE "code_verification_connexion" ADD CONSTRAINT "code_verification_connexion_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;
