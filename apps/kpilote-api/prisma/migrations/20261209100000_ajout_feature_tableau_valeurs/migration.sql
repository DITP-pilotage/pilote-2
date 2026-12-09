-- Tableau des valeurs par axe sur la fiche indicateur : masqué tant que la feature est désactivée.
-- Une base qui a déjà joué cette migration sous son ancienne date garde sa ligne.
INSERT INTO "feature" ("id", "key", "nom", "etat", "created_at", "updated_at")
VALUES (gen_random_uuid(), 'TABLEAU_VALEURS', 'Tableau des valeurs par axe sur la fiche indicateur', 'DESACTIVE', now(), now())
ON CONFLICT ("key") DO NOTHING;
