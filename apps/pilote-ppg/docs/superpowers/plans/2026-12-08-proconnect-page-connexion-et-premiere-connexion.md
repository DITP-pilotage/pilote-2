# Page de connexion ProConnect et première connexion ProConnect — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expliquer le passage à ProConnect sur la page de connexion (PIL-2137), puis dater en base la première connexion ProConnect de chaque compte (PIL-2018), en deux PR empilées.

**Architecture:** PR 1 = composants client dans `PageConnexion/`, affichés selon le flip `NEXT_PUBLIC_FF_PROCONNECT`. PR 2 = une colonne nullable sur `utilisateur`, écrite par `MettreAJourLaDerniereConnexionUseCase` (appelé par le callback `jwt` de NextAuth après une connexion réussie).

**Tech Stack:** Next.js, React, Tailwind (classes DSFR), Prisma, Vitest (intégration serveur).

**Spec:** `apps/pilote-ppg/docs/superpowers/specs/2026-12-08-proconnect-page-connexion-et-premiere-connexion-design.md`

## Global Constraints

- Textes, commentaires, commits et PR en français ; métier en français, technique en anglais dans les identifiants.
- Commits `type(PIL-xxxx): description` ; titre de PR terminé par `(PIL-xxxx)` ; base `dev`.
- Prettier sur les fichiers modifiés uniquement ; `schema.prisma` édité à la main (pas de `prisma format`).
- Pas de test client : aucun composant voisin de `PageConnexion/` n'en a.
- Base de test : `migrate deploy` (jamais `migrate reset`).

## Review Focus

- Flip fermé : l'encart ne s'affiche pas et le sous-titre d'attente reste (vérification visuelle, tâche 1).
- Email en casse mixte (`Agent@…`) : la date est quand même écrite (test, tâche 2).
- Email inconnu : aucune erreur ne remonte (test existant, tâche 2).
- Connexion Keycloak après une connexion ProConnect : la date ne bouge pas (test, tâche 2).
- Refus ProConnect : n'atteint pas le cas d'usage (par construction, callback `signIn` ; rien à tester ici).

---

### Task 1: PR 1 — page de connexion (PIL-2137)

**Files:**

- Create: `apps/pilote-ppg/src/client/components/_commons/Icones/UserLineIcon.tsx` (Remix « user-line », même forme que `AccountIcon`)
- Create: `apps/pilote-ppg/src/client/components/PageConnexion/EncartPassageProConnect.tsx`
- Create: `apps/pilote-ppg/src/client/components/PageConnexion/BoutonIdentifiantsPilote.tsx`
- Modify: `apps/pilote-ppg/src/client/components/PageConnexion/PageConnexion.tsx`

**Interfaces:**

- Produces: `EncartPassageProConnect = () => JSX` (sans prop) ; `BoutonIdentifiantsPilote = ({ onClick }: { onClick: () => void }) => JSX`.

- [ ] **Step 1:** branche `feat/PIL-2137-page-connexion-proconnect` depuis `dev`.
- [ ] **Step 2:** `EncartPassageProConnect` : `Callout.Root color="blue"`, `Callout.Icon`, `Callout.Text` ; textes exacts de la spec ; « PILOTE », « ProConnect », les deux bénéfices et l'appel à tester en `font-bold text-primary` ; bloc « À noter : » sur fond blanc, liste à puces ; lien « le centre d'aide » vers `https://proconnect.crisp.help/fr/` avec `target="_blank"`, `rel="noopener noreferrer"`, `title="Centre d'aide ProConnect - nouvelle fenêtre"`.
- [ ] **Step 3:** `BoutonIdentifiantsPilote` : `<button type="button">` pleine largeur, bordure `primary`, fond blanc, survol `bg-dsfr-alt-blue-france` ; pastille ronde bleu clair avec `UserLineIcon` ; libellé `text-primary` « Se connecter avec mes identifiants PILOTE » puis « Adresse électronique et mot de passe » en `text-xs text-dsfr-mention-grey` ; `ArrowSLine1Icon` (chevron droit) à droite.
- [ ] **Step 4:** `PageConnexion` : encart entre l'alerte et `BoutonProConnect`, seulement si `ffProConnect` ; `BoutonIdentifiantsPilote` remplace le `Button` secondaire.
- [ ] **Step 5:** vérifier dans le navigateur (`preview_start` « pilote-ppg », `/connexion`) flip ouvert et fermé, desktop et mobile ; la regex e2e `/identifiants PILOTE/` trouve toujours le bouton.
- [ ] **Step 6:** `pnpm lint` (via `dotenv run -f .env.test`), Prettier sur les fichiers modifiés, commit avec la spec et ce plan.

### Task 2: PR 2 — première connexion ProConnect (PIL-2018)

**Files:**

- Create: `apps/pilote-ppg/src/database/prisma/migrations/20261208120000_utilisateur_date_premiere_connexion_proconnect/migration.sql`
- Modify: `apps/pilote-ppg/src/database/prisma/schema.prisma` (modèle `utilisateur`, après `dernier_provider_connexion`)
- Modify: `apps/pilote-ppg/src/server/gestion-utilisateur/usecases/MettreAJourLaDerniereConnexionUseCase.ts`
- Modify: `apps/pilote-ppg/src/server/gestion-utilisateur/infrastructure/sql/ConvertirUtilisateurEnUtilisateurModel.ts` (champ omis)
- Test: `apps/pilote-ppg/src/server/gestion-utilisateur/__tests__/usecases/MettreAJourLaDerniereConnexionUseCase.integration.test.ts`

**Interfaces:**

- Consumes: `PROVIDER_PROCONNECT` de `@/server/authentification/infrastructure/nextauth/ErreurProConnect`.
- Produces: colonne `utilisateur.date_premiere_connexion_proconnect: Date | null`.

- [ ] **Step 1:** branche `feat/PIL-2018-premiere-connexion-proconnect` depuis la branche de la tâche 1.
- [ ] **Step 2:** tests d'intégration (échouent tant que la colonne n'existe pas) :
  - « date la première connexion ProConnect » : utilisateur sans date, connexion `proconnect` au `2026-12-10T09:00:00Z` avec l'email en casse mixte → `date_premiere_connexion_proconnect = 2026-12-10T09:00:00Z` ;
  - « conserve la date de la première connexion ProConnect » : date `2026-12-10T09:00:00Z`, connexion `proconnect` au `2026-12-11T09:00:00Z` → date inchangée ;
  - « une connexion Keycloak ne date pas de connexion ProConnect » : sans date, connexion `keycloak` → `null` ;
  - « une connexion Keycloak conserve la date de connexion ProConnect » : date `2026-12-10T09:00:00Z`, connexion `keycloak` → inchangée.
- [ ] **Step 3:** migration commentée `ALTER TABLE "public"."utilisateur" ADD COLUMN "date_premiere_connexion_proconnect" TIMESTAMP(3);` ; `date_premiere_connexion_proconnect DateTime?` dans le schéma ; `prisma generate` ; `migrate deploy` sur la base de test.
- [ ] **Step 4:** dans le `try` du cas d'usage, après l'`update` existant et seulement si `provider === PROVIDER_PROCONNECT` : `updateMany` filtré sur l'email normalisé et `date_premiere_connexion_proconnect: null`.
- [ ] **Step 5:** les tests du fichier passent (`pnpm test:server:integration` ciblé) ; `pnpm lint` ; commit.

### Task 3: PR empilées

- [ ] **Step 1:** pousser les deux branches ; PR 1 sur `dev`, PR 2 sur la branche de la PR 1 ; titres `feat(ppg): … (PIL-2137)` et `feat(ppg): … (PIL-2018)`.
- [ ] **Step 2:** créer la pile GitHub (`POST repos/DITP-pilotage/pilote-2/stacks`, en-tête `X-GitHub-Api-Version: 2026-03-10`, PR de bas en haut).
