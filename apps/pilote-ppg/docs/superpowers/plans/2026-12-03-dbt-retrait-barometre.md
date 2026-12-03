# PR 10 : retrait du baromètre du dbt, plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** retirer du projet dbt les modèles du baromètre et ceux qui n'existent que pour lui, sans écrire dans aucune base.

**Architecture:** suppression de fichiers de modèles et de leur configuration, puis mise à jour des scripts et de la doc qui les citent. Aucune logique SQL ne change. La validité se prouve par `dbt parse`, `dbt ls` et le lint SQL de la CI, tous sur la cible duckdb `local`.

**Tech Stack:** dbt-core 1.11 (dbt-postgres en prod, dbt-duckdb pour la cible `local`), sqlfluff 4.2 avec le templater dbt, Prisma (commentaire seulement).

**Spec:** `apps/pilote-ppg/docs/superpowers/specs/2026-12-03-dbt-retrait-barometre-design.md`

## Global Constraints

- Ne rien exécuter qui écrive dans une base Postgres : ni `dbt run`, ni `dbt build`, ni `dbt seed`, ni `sqlfluff fix`. `DBT_TARGET=local` sur toutes les commandes dbt et sqlfluff.
- La base démo (`postgres-pilote-demo`, port 9988) est une copie de prod : lecture seule.
- Ne pas toucher à la table `raw_data.metadata_engagement` ni aux colonnes `nom_barometre`, `description_barometre`, `est_barometre`, `partitionne_vacg_par`, `vacg_operation`, `nom_engagement`.
- Rien dans copilot (`/Users/tristanconti/Documents/copilot`) : lecture seule.
- Pas de commit, de push ni de PR sans demande explicite de l'utilisateur. Format le moment venu : `refactor(data-management): …`, PR en français sur `dev`.
- Outils : ceux du checkout principal, `V=/Users/tristanconti/Documents/pilote-2/apps/pilote-ppg-data-management/.venv/bin`, lancés depuis `apps/pilote-ppg-data-management` du worktree.

## Review Focus

- Un autre modèle, un test ou un `unit_tests.yml` qui ferait `ref()` à un modèle retiré : `dbt parse` échouerait. Couvert par la tâche 1, étape 4.
- Un sélecteur de script qui viserait encore `barometre` : `dbt run --select … barometre` ne sélectionnerait rien et dbt avertirait sans échouer, donc l'erreur passerait inaperçue. Couvert par le `git grep` de la tâche 2.
- Une source déclarée sans modèle qui la lit : sans effet pour dbt, mais la déclaration `metadata_engagement` doit partir avec son seul lecteur. Couvert par la tâche 1, étape 5.
- Une configuration `dbt_project.yml` sans dossier correspondant : dbt avertit (« unused configuration paths ») sans échouer. Couvert par la tâche 1, étape 4 (aucun avertissement de ce type).

---

### Task 1 : retirer les modèles et leur configuration dbt

**Files:**
- Delete: `apps/pilote-ppg-data-management/models/barometre/` (`baro_meta_chantiers.sql`, `baro_meta_engagement.sql`, `baro_meta_indicateurs.sql`, `tous_indicateurs.sql`, `schema.yml`)
- Delete: `apps/pilote-ppg-data-management/models/df3/6_analytics/df3_indicateur_unnest_va.sql` (et le dossier `6_analytics`, vide ensuite)
- Delete: `apps/pilote-ppg-data-management/models/staging/ppg_metadata/table/stg_ppg_metadata__engagement.sql`
- Modify: `apps/pilote-ppg-data-management/models/staging/import/sources.yml:8-9` (entrée `metadata_engagement`)
- Modify: `apps/pilote-ppg-data-management/dbt_project.yml:30-32` (bloc `barometre:`)
- Modify: `apps/pilote-ppg-data-management/models/staging/ppg_metadata/table/schema.yml:46-47` (description de `nom_engagement`)

**Interfaces:**
- Consumes : rien.
- Produces : un projet dbt sans nœud `baro_meta_*`, `tous_indicateurs`, `df3_indicateur_unnest_va`, `stg_ppg_metadata__engagement`, ni source `ppg_metadata.metadata_engagement`.

- [ ] **Step 1 : préparer les dépendances dbt dans le worktree**

Run : `cp -R /Users/tristanconti/Documents/pilote-2/apps/pilote-ppg-data-management/dbt_packages apps/pilote-ppg-data-management/`
Expected : `dbt_packages/dbt_utils` et `dbt_packages/elementary` présents (dossier ignoré par git).

- [ ] **Step 2 : établir la référence avant changement**

Run : `DBT_TARGET=local $V/dbt parse` puis `DBT_TARGET=local $V/dbt ls --resource-type model --select barometre df3_indicateur_unnest_va stg_ppg_metadata__engagement --output name`
Expected : parse sans erreur ; `ls` liste les 6 modèles (4 du baromètre, `df3_indicateur_unnest_va`, `stg_ppg_metadata__engagement`).

- [ ] **Step 3 : supprimer les fichiers et la configuration**

`git rm -r` des fichiers listés ci-dessus. Dans `sources.yml`, retirer l'entrée `metadata_engagement` et sa description. Dans `dbt_project.yml`, retirer les trois lignes du bloc `barometre:`. Description de `nom_engagement` : `"Nom court de l'engagement associé au chantier (engagement_short). Lu par copilot."`

- [ ] **Step 4 : valider le projet**

Run : `DBT_TARGET=local $V/dbt parse`
Expected : aucune erreur, aucun avertissement « unused configuration paths » ni de `ref` vers un modèle absent.

Run : `DBT_TARGET=local $V/dbt ls --resource-type model --select barometre df3_indicateur_unnest_va stg_ppg_metadata__engagement --output name`
Expected : aucun modèle listé (dbt avertit que la sélection ne correspond à rien).

- [ ] **Step 5 : vérifier la source**

Run : `DBT_TARGET=local $V/dbt ls --resource-type source --output name | grep -c metadata_engagement`
Expected : `0`.

- [ ] **Step 6 : commit (seulement sur demande de l'utilisateur)**

---

### Task 2 : scripts, doc et commentaire Prisma

**Files:**
- Modify: `apps/pilote-ppg-data-management/scripts/7_exposition.sh:22`
- Modify: `apps/pilote-ppg-data-management/scripts/README.md:9,11`
- Modify: `apps/pilote-ppg-data-management/DBT_RECOMMENDATIONS.md:46-112`
- Modify: `apps/pilote-ppg/src/database/prisma/schema.prisma:612`

**Interfaces:**
- Consumes : tâche 1 (plus de dossier `barometre`).
- Produces : rien.

- [ ] **Step 1 : modifier les fichiers**

- `7_exposition.sh` : `dbt run --select exposition df3`.
- `scripts/README.md` : `dbt run --select barometre` devient `dbt run --select staging` (versions docker et locale).
- `DBT_RECOMMENDATIONS.md` : retirer la section « Analyse détaillée de la structure des modèles - Domaine Baromètre » jusqu'à la fin de son « Exemple de structure proposée » inclus. Garder « Prochaines étapes ».
- `schema.prisma` : supprimer la ligne de commentaire au-dessus de `model metadata_engagement`.

- [ ] **Step 2 : vérifier**

Run : `bash -n apps/pilote-ppg-data-management/scripts/7_exposition.sh`
Expected : aucune sortie.

Run : `git grep -n -i -E "baro_meta|tous_indicateurs\.sql|df3_indicateur_unnest_va|stg_ppg_metadata__engagement|select[^\n]*barometre" -- apps/pilote-ppg-data-management apps/pilote-ppg/src`
Expected : aucune ligne.

Run : `git grep -n "décommissionnement du baromètre" -- apps/pilote-ppg`
Expected : aucune ligne.

Run : `npx prisma format --check --schema apps/pilote-ppg/src/database/prisma/schema.prisma` avec le Prisma du checkout principal (ou `pnpm -F @pilote/ppg lint` si les `node_modules` du worktree sont installés).
Expected : schéma valide, rien à reformater.

- [ ] **Step 3 : commit (seulement sur demande de l'utilisateur)**

---

### Task 3 : lint SQL comme la CI, puis description de PR

**Files:**
- Create (hors dépôt) : brouillon de description de PR dans le dossier de notes partagé, `pr10-dbt-barometre.md`

**Interfaces:**
- Consumes : tâches 1 et 2.
- Produces : la description de PR, avec la section pour l'équipe copilot et l'ordre de déploiement de la spec.

- [ ] **Step 1 : lint SQL**

Run (depuis `apps/pilote-ppg-data-management`) : `DBT_TARGET=local $V/sqlfluff lint models/`
Expected : même résultat que la CI sur `dev` : aucune violation, ou les mêmes violations qu'avant le changement (relancer sur `dev` pour comparer si besoin). Supprimer ensuite le fichier `ditp_pilote.duckdb` éventuellement créé s'il n'est pas ignoré par git.

- [ ] **Step 2 : rédiger la description de PR**

Sections : ce qui change ; ce qui se passe en base après déploiement (tableau de la spec) ; pour l'équipe copilot (ce qu'elle importe, l'échec de tout l'import si la table manque, la requête de remplacement et sa vérification sur la base démo) ; ordre de déploiement (copilot, puis PR 10, puis PR 11) ; vérifications faites. Finir par la ligne d'attribution Claude Code.

- [ ] **Step 3 : nettoyer**

`git status` ne montre que les changements prévus et les deux docs `superpowers` (spec et plan).

---

### Task 4 (ajout du 2026-12-08) : script de suppression des relations

Les relations du baromètre ne sont pas des objets Prisma : leur suppression sort de la migration de la PR 11 et devient un script à usage unique de cette PR.

**Files:**
- Create: `apps/pilote-ppg/scripts/migration/20261208-supprime-barometre.sql`
- Modify: `apps/pilote-ppg/scripts/migration/README.md` (portée des scripts)

- [ ] **Step 1 : écrire le script**

Dans une transaction : `DROP SCHEMA IF EXISTS "barometre" CASCADE`, puis `DROP TABLE IF EXISTS` de `df3.df3_indicateur_unnest_va` et `raw_data.stg_ppg_metadata__engagement`, sans `CASCADE`. L'en-tête dit quand le lancer : après le déploiement du datajob, avant la migration de la PR 11.

- [ ] **Step 2 : le jouer sur une base jetable**

Base jetable restaurée depuis le schéma de la démo (`pg_dump --schema-only`, jamais la démo elle-même). Lancer `run_migration.sh` avec `DATABASE_URL` vers cette base.
Expected : le schéma `barometre` et les deux tables disparaissent, et aucune autre relation (comparer `pg_class` avant et après). Un second passage ne fait rien et sort en 0. Supprimer la base ensuite.

- [ ] **Step 3 : description de PR**

L'ordre de déploiement gagne une étape : le script, sur chaque environnement, entre le datajob et la PR 11. Les contrôles prod en lecture seule sur le baromètre et les deux tables passent de la PR 11 à celle-ci.
