# Répartition géographique par les mailles applicables : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** la section « Répartition géographique » et la présence d'un chantier dans les listes départementale et régionale dépendent des mailles applicables du chantier. Les quatre colonnes `possede_*` de `chantier_identite` sont supprimées.

**Architecture :** le client lit `maillesApplicables`, déjà présent dans les contrats de la page chantier et du rapport détaillé. Le filtre des deux use cases de liste lit `chantier_identite.mailles_applicables`. Une migration Prisma supprime les colonnes. dbt n'est pas modifié : il les produit encore, et le `MERGE` les ignore.

**Tech Stack :** Next.js, Prisma 7 (PostgreSQL), Vitest (projets `server-unit`, `server-integration`, `client`), seed e2e chargé par `\COPY` positionnel.

**Spec :** `apps/pilote-ppg/docs/superpowers/specs/2026-12-07-repartition-geographique-mailles-applicables-design.md`

## Global Constraints

- Chemins relatifs à `apps/pilote-ppg` (`$APP`), sauf mention contraire. Worktree : `/Users/tristanconti/Documents/pilote-2/.claude/worktrees/possede-taux-avancement-jalon-bc87e6`.
- Aucun fichier de `apps/pilote-ppg-data-management` ne change.
- Nommage : métier en français, technique en anglais. Pas de variable d'un ou deux caractères. Tests en `expect(result).toEqual([...])`, commentaires limités à Given / When / Then.
- Pas de commit, de push ni de PR sans demande explicite de Triko.
- `pilote_demo` reste en lecture seule. La base de test partagée (`postgres-pilote-test`, base `postgres`) n'est pas modifiée : les tests serveur tournent sur une copie jetable (tâche 4).
- Prettier seulement sur les fichiers modifiés.

## Review Focus

- Page chantier en `NAT-FR` avec `?maille=departementale` pour un chantier aux seules mailles régionale et nationale : la section ne s'affiche plus. C'est voulu (spec, 9 chantiers actifs), et aucun test automatique ne le couvre : à regarder en relecture de `SectionRepartitionGeographique.tsx`.
- Un chantier dont `mailles_applicables` est vide (défaut des fixtures Prisma) disparaît des listes départementale et régionale. Les fixtures des tests existants doivent donc déclarer leurs mailles (tâche 2).
- À la maille nationale, le filtre ne change pas : un chantier non territorialisé reste listé en `NAT-FR` (test de la tâche 2).
- Impression du rapport détaillé : les deux cartes s'affichent dès que la section s'affiche.
- Seed e2e : CH-108 est non territorialisé mais déclaré applicable partout. Il entre désormais dans les listes départementale et régionale des e2e (tâche 4, à surveiller).

---

### Task 1 : client et contrats lisent les mailles applicables

**Files :**
- Modify : `src/client/components/PageChantier/sections/SectionRepartitionGeographique.tsx`
- Modify : `src/client/components/PageRapportDétaillé/Chantier/RapportDétailléChantier.tsx:173-195`
- Modify : `src/client/components/PageRapportDétaillé/Cartes/Cartes.tsx`
- Modify : `src/shared/chantier/Chantier.interface.ts:51-52`
- Modify : `src/server/chantiers/app/contrats/ChantierContrat.ts:193-200`
- Modify : `src/server/chantiers/app/contrats/ChantierAccueilContratV2.ts:69-73, 279-286`
- Modify : `src/server/chantiers/app/contrats/ChantierRapportDetailleContratV2.ts:109-110, 409-416`
- Modify : `src/server/chantiers/__tests__/domain/Chantier.unit.test.ts:66-70`

**Interfaces :**
- Produces : les types `Chantier`, `ChantierAccueilContratV2` et `ChantierRapportDetailleContrat` n'ont plus `tauxAvancementDonnéeTerritorialisée` ni `météoDonnéeTerritorialisée`. `CartesProps` n'a plus `afficheCarteAvancement` ni `afficheCarteMétéo`.

- [ ] **Step 1 : section de la page chantier.** Dans `SectionRepartitionGeographique.tsx` : `const estVisible = chantier.maillesApplicables.includes(mailleSelectionnee);`. `mailleSelectionnee` vaut toujours `departementale` ou `regionale` (`maillesInternes`).
- [ ] **Step 2 : rapport détaillé.** Dans `RapportDétailléChantier.tsx`, la condition de la section devient `chantier.maillesApplicables.includes(mailleSelectionnee)`. Retirer les props `afficheCarteAvancement` et `afficheCarteMétéo` de `<Cartes>`. Dans `Cartes.tsx`, retirer ces deux props et leurs conditions : les deux cartes s'affichent toujours (`Cartes` n'a pas d'autre appelant).
- [ ] **Step 3 : contrats et types.** Retirer les deux champs des trois contrats, de leurs types et de `Chantier.interface.ts`, ainsi que de la fixture de `Chantier.unit.test.ts`. Retirer les imports devenus inutiles.
- [ ] **Step 4 : vérifier qu'il ne reste aucun lecteur.** Run : `grep -rn "DonnéeTerritorialisée\|afficheCarteAvancement\|afficheCarteMétéo" src`. Expected : aucune ligne.
- [ ] **Step 5 : types.** Run : `pnpm lint:tsc` (dans `$APP`, avec `pnpm exec dotenv run -f .env.test --` si la config Prisma l'exige). Expected : aucune erreur (les use cases lisent encore `possede_*`, qui existe jusqu'à la tâche 3).

### Task 2 : le filtre des listes lit les mailles applicables

**Files :**
- Modify : `src/server/chantiers/usecases/RecupererChantiersAccessiblesEnLectureUseCaseV2.ts:36-48`
- Modify : `src/server/chantiers/usecases/RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2.ts:38-50`
- Test : `src/server/chantiers/__tests__/usecases/RecupererChantiersAccessiblesEnLectureUseCaseV2.integration.test.ts`
- Test : `src/server/chantiers/__tests__/usecases/RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2.integration.test.ts`

**Interfaces :**
- Consumes : `CODES_MAILLES` de `@/shared/maille/mailleSQLParser` (`departementale → "DEPT"`, `regionale → "REG"`).
- Produces : plus aucune lecture de `possede_*` dans les use cases.

- [ ] **Step 1 : déclarer les mailles dans les fixtures existantes.** Dans les deux fichiers de test, chaque `fixtures.chantierIdentite({ …, est_territorialise: true })` reçoit `mailles_applicables: ["NAT", "REG", "DEPT"]`. Sans cela, les tests actuels perdront leurs chantiers en maille départementale.
- [ ] **Step 2 : test qui échoue (liste de l'accueil).** Dans `RecupererChantiersAccessiblesEnLectureUseCaseV2.integration.test.ts`, ajouter `it("ne liste à une maille territoriale que les chantiers pour qui elle est applicable", …)` :
  - Given : trois chantiers, chacun avec une ligne `DEPT-87` (`est_applicable: true`) et une ligne `NAT-FR` (`est_applicable: true`) :
    - `CH-DEPT` : `est_territorialise: true`, `mailles_applicables: ["NAT", "REG", "DEPT"]` ;
    - `CH-REG` : `est_territorialise: true`, `mailles_applicables: ["NAT", "REG"]` ;
    - `CH-NAT` : `est_territorialise: false`, `mailles_applicables: ["NAT"]`.
  - When / Then : `(await run(ids)).map(({ id }) => id)` vaut `["CH-DEPT"]` ; `(await run(ids, "NAT-FR", "nationale")).map(({ id }) => id)`, trié, vaut `["CH-DEPT", "CH-NAT", "CH-REG"]`.
- [ ] **Step 3 : vérifier l'échec.** Sur la base jetable (tâche 4, étapes 1 et 2, à faire avant celle-ci) : `DATABASE_URL=<copie> pnpm exec vitest run --project server-integration RecupererChantiersAccessiblesEnLectureUseCaseV2`. Expected : FAIL, `CH-REG` en trop en maille départementale.
- [ ] **Step 4 : implémenter.** Dans les deux use cases, `appliquerFiltreTerritorialise(chantier, mailleChantier)` renvoie `mailleChantier === "nationale" || chantier.mailles_applicables.includes(CODES_MAILLES[mailleChantier])`. Le reste du filtre (DROM, `est_applicable` de la ligne) ne change pas.
- [ ] **Step 5 : même test pour le rapport détaillé.** Dans le fichier `…RapportDetailleV2.integration.test.ts`, ajouter le même cas avec son `run(sorting, territoireCode, mailleChantier)`. Ajouter les trois identifiants aux habilitations de lecture du fichier.
- [ ] **Step 6 : vérifier.** Run : les deux fichiers de test. Expected : PASS, y compris les tests existants.

### Task 3 : suppression des colonnes (migration, Prisma, seed, fixtures)

**Files :**
- Create : `src/database/prisma/migrations/20261207120000_supprime_possede_chantier_identite/migration.sql`
- Modify : `src/database/prisma/schema.prisma:110-113`
- Modify : `src/server/chantiers/domain/PrismaChantier.ts:20-23`
- Modify : `src/server/chantiers/infrastructure/adapters/PrismaChantierRepository.ts:50-53` (`CHANTIER_IDENTITE_SELECT`)
- Modify : `tests/seed/public/chantier_identite.csv`
- Modify : `src/server/fiche-territoriale/__tests__/infrastructure/adapters/PrismaChantierRepository.integration.test.ts`

**Interfaces :**
- Consumes : tâches 1 et 2 (plus aucun lecteur).

- [ ] **Step 1 : migration.** Éditer à la main (pas de `prisma format`) :

```sql
-- Section « Répartition géographique » et listes territoriales : décidées par les mailles applicables.
-- dbt produit encore ces colonnes dans chantier_identite.sql : le MERGE les ignore. La PR de nettoyage dbt les retire du modèle.
ALTER TABLE "public"."chantier_identite"
  DROP COLUMN "possede_taux_avancement_departemental",
  DROP COLUMN "possede_taux_avancement_regional",
  DROP COLUMN "possede_meteo_departemental",
  DROP COLUMN "possede_meteo_regional";
```

- [ ] **Step 2 : schéma et sélection.** Retirer les quatre champs de `schema.prisma`, de `PrismaChantier.ts` et de `CHANTIER_IDENTITE_SELECT`, puis `pnpm exec dotenv run -f .env.test -- pnpm exec prisma generate`.
- [ ] **Step 3 : fixtures.** Retirer les lignes `possede_taux_avancement_*` et `possede_meteo_*` des fixtures de `fiche-territoriale/…/PrismaChantierRepository.integration.test.ts`.
- [ ] **Step 4 : seed.** Retirer les quatre colonnes **par nom** de `tests/seed/public/chantier_identite.csv` avec le module `csv` de Python (`QUOTE_MINIMAL`, `lineterminator="\n"`). Contrôle : chaque ligne relue avec un vrai parseur CSV a le même nombre de champs que l'en-tête (18), et l'ancienne ligne privée des quatre champs est égale à la nouvelle. `git diff --word-diff` ne montre que des retraits.
- [ ] **Step 5 : plus aucune trace dans l'appli.** Run : `grep -rn "possede_" src tests evals`. Expected : seulement la migration du 2025-01-23 et la nouvelle.

### Task 4 : vérifications

- [ ] **Step 1 : dépendances du worktree.** À la racine du worktree : `pnpm install --frozen-lockfile`, puis `prisma generate` comme en tâche 3.
- [ ] **Step 2 : base de test jetable.** Dans `postgres-pilote-test` : `createdb pilote_test_pr13`, `pg_dump postgres | psql pilote_test_pr13` (méthode de la mémoire « base de test locale »), puis `DATABASE_URL=…/pilote_test_pr13 pnpm exec prisma migrate deploy`. Expected : les migrations `20261203120000`, `20261203140000` et `20261207120000` s'appliquent.
- [ ] **Step 3 : lint.** `pnpm exec dotenv run -f .env.test -- pnpm lint`. Expected : OK.
- [ ] **Step 4 : tests serveur.** `DATABASE_URL=…/pilote_test_pr13 pnpm test:server`. Expected : tout passe, hors échecs préexistants connus (`MinistèreSQLRepository`).
- [ ] **Step 5 : tests client.** `pnpm test:client`. Expected : tout passe.
- [ ] **Step 6 : nettoyage.** `dropdb pilote_test_pr13`.
- [ ] **Step 7 : e2e.** Demander à Triko s'il veut les lancer. Points d'attention : CH-108 dans les listes départementale et régionale, et `expectNationalStructure` (section « Répartition géographique » en `NAT-FR` pour CH-129 et CH-070, applicables partout).
- [ ] **Step 8 : commit, seulement sur demande de Triko.** Un commit `docs(ppg)` pour la spec et le plan, puis un commit `refactor(ppg)` pour le code : la section « Répartition géographique » et les listes territoriales suivent les mailles applicables.
