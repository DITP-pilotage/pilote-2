# PR 11 : migration qui supprime le mandat. Plan d'implémentation

> **Pour les agents :** sous-skill requis : superpowers:subagent-driven-development (recommandé) ou superpowers:executing-plans, pour exécuter ce plan tâche par tâche. Les étapes utilisent la syntaxe à cocher (`- [ ]`).

**Objectif :** une migration supprime en base les colonnes mandat et les objets dbt orphelins. Le schéma Prisma, les tests, le seed e2e et les seeds d'evals suivent.

**Architecture :**
- une migration SQL écrite à la main, et 9 champs retirés de `schema.prisma` ;
- `tsc` repère ensuite toutes les fixtures qui écrivent une colonne disparue ;
- les CSV du seed e2e sont réécrits par un script qui retire des colonnes par nom ;
- tout est vérifié sur une **copie** de la base de test, jamais sur la base partagée.

**Stack :** Prisma 7, PostgreSQL, Vitest, TypeScript.

**Spec :** `docs/superpowers/specs/2026-12-03-migration-suppression-mandat-design.md`

Toutes les commandes se lancent depuis `apps/pilote-ppg`. Les chemins sont relatifs à ce dossier.

## Contraintes globales

- Migration : `src/database/prisma/migrations/20261203120000_supprime_colonnes_mandat/migration.sql`, avec le SQL de la décision 4 de la spec, mot pour mot.
- Champs retirés de `schema.prisma` :
  - `chantier_territoire` : `taux_avancement_mandat`, `date_taux_avancement_mandat`, `ecart` ;
  - `indicateur_territoire` : `taux_avancement_mandat`, `taux_avancement_mandat_proposition`, `valeur_cible_mandat`, `date_valeur_cible_mandat`, `valeur_actuelle_mandat`, `date_valeur_actuelle_mandat`.
- Restent : `tendance`, `tendance_int_index`, `taux_avancement_mandat_valeur_precedente`, `date_taux_avancement_mandat_valeur_precedente`, `chantier_territoire_jalon.ecart`, et la clé JSON `taux_avancement_mandat` de `evolution_avancement` (fixtures et CSV compris).
- On ne touche pas au commentaire de `metadata_engagement` (PR 10).
- On n'écrit ni sur `postgres-pilote-demo`, ni sur la base `postgres` de `postgres-pilote-test`. On écrit seulement sur la copie `pilote_test_pr11`.
- Pas de `prisma format` : on édite `schema.prisma` à la main.
- Prettier uniquement sur les fichiers modifiés.
- Textes, commentaires et commits en français. Pas de commit, de push, d'e2e ni de `pnpm eval` sans l'accord explicite de Triko.

## Points à surveiller à la relecture

1. **Un lecteur SQL brut d'une colonne supprimée**, invisible pour `tsc` (`$queryRaw`, fichier `.sql`, chaîne de caractères) : il casserait en prod après la migration. Vérification : `git grep` final sur `src/` et `scripts/`, tâche 5, étape 2.
2. **CSV du seed e2e décalé** : le `\COPY` positionnel chargerait des valeurs dans la mauvaise colonne, sans erreur si les types concordent. Vérification : contrôle de structure contre la table migrée, tâche 3, étape 4.
3. **Une dépendance en prod que la démo n'a pas** (vue, trigger, policy, fonction ou clé étrangère hors `barometre`, sur une colonne, une table ou une vue supprimée) : la migration échouerait au déploiement et bloquerait les suivants (P3009). Vérification : requêtes de contrôle prêtes à lancer en prod, dans la description de PR (tâche 6).
4. **Un test qui opposait mandat et jalon et qui ne prouve plus rien** une fois le volet mandat retiré : il passerait sans rien vérifier. Vérification : liste fermée de la tâche 2, étape 3 (titre revu, ou test supprimé s'il fait doublon).
5. **Le seed de build** (`prisma db seed`, lancé par `pnpm build`) écrivant une colonne supprimée ferait échouer le déploiement. Vérification : le `git grep` de la tâche 5 couvre `src/database/`.

---

### Tâche 0 : préparer le worktree et la base de test copiée

- [ ] **Étape 1 :** `pnpm install --frozen-lockfile` à la racine du dépôt, puis `pnpm exec dotenv run -f .env.test -- pnpm exec prisma generate`. Attendu : `node_modules/.prisma/client` existe.
- [ ] **Étape 2 :** copier la base de test partagée :
  ```bash
  docker exec postgres-pilote-test createdb -U postgres pilote_test_pr11
  docker exec postgres-pilote-test sh -c 'pg_dump -U postgres postgres | psql -q -U postgres -d pilote_test_pr11'
  ```
  Attendu : `\dt public.*` de la copie liste `chantier_territoire`.
- [ ] **Étape 3 :** dans chaque shell de test, exporter l'URL de la copie sans l'afficher :
  ```bash
  export DATABASE_URL="$(grep '^DATABASE_URL=' .env.test | cut -d= -f2- | sed -E 's#/[^/?]+(\?|$)#/pilote_test_pr11\1#')"
  ```
  `vitest.setup.server.ts` charge `.env.test` sans `override` : la variable exportée l'emporte.

### Tâche 1 : migration et `schema.prisma`

**Fichiers :**
- Créer : `src/database/prisma/migrations/20261203120000_supprime_colonnes_mandat/migration.sql`
- Modifier : `src/database/prisma/schema.prisma` (modèles `chantier_territoire` et `indicateur_territoire`)

**Interfaces :**
- Produit : un client Prisma sans les 9 champs. Les tâches 2 à 4 partent des erreurs `tsc` qui en résultent.

- [ ] **Étape 1 :** écrire `migration.sql` : le bloc SQL de la décision 4 de la spec, commentaires compris.
- [ ] **Étape 2 :** retirer les 9 lignes de `schema.prisma`, sans réaligner les lignes voisines.
- [ ] **Étape 3 :** `pnpm exec prisma migrate deploy` (avec le `DATABASE_URL` de la copie). Attendu : `20261203120000_supprime_colonnes_mandat` appliquée, aucune erreur.
- [ ] **Étape 4 :** `pnpm exec prisma migrate diff --from-config-datasource --to-schema src/database/prisma/schema.prisma --script`. Attendu : seulement les dérives de clés étrangères déjà connues (`metadata_perimetres`, `metadata_ppgs`), et aucune ligne qui cite `chantier_territoire` ou `indicateur_territoire`.
- [ ] **Étape 5 :** `pnpm exec prisma generate`, puis `pnpm lint:tsc 2>&1 | grep -E "error TS" | cut -d'(' -f1 | sort | uniq -c`. Attendu : des erreurs, **uniquement** dans des fichiers de test, de fixtures ou d'evals. Une erreur dans le code de l'app voudrait dire que la PR 8 a oublié une lecture : s'arrêter et le signaler.

### Tâche 2 : fixtures et tests d'intégration

**Fichiers** (ceux repérés le 2026-12-03 ; la sortie `tsc` de la tâche 1 fait foi) :
- `src/server/chantiers/__tests__/infrastructure/adapters/PrismaChantierRepository.integration.test.ts`
- `src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts`
- `src/server/chantiers/infrastructure/sql/IndicateurSQLRepository.integration.test.ts`
- `src/server/fiche-conducteur/__tests__/infrastructure/adapters/PrismaChantierRepository.integration.test.ts` et `PrismaIndicateurRepository.integration.test.ts`
- `src/server/fiche-territoriale/__tests__/infrastructure/adapters/PrismaChantierRepository.integration.test.ts` et `PrismaIndicateurRepository.integration.test.ts`
- `src/server/chantiers/__tests__/query/GetChantiersQuery.integration.test.ts`, `GetChantiersEnRetardQuery.integration.test.ts`, `GetChantiersEnDifficulteQuery.integration.test.ts`
- `src/server/chantiers/__tests__/infrastructure/queries/GetIndicateursNonAJourQuery.integration.test.ts`, `GetTerritoiresNonAJourQuery.integration.test.ts`, et ceux qui passent `ecart` à `fixtures.chantierTerritoire` (`GetChantiersSignalesQuery`, `GetChantiersSignalesDetailQuery`, `GetSituationChantierQuery`, `ChantiersSignalesDataFetcher`, à confirmer par `tsc`)
- `src/server/chantiers/__tests__/usecases/ExportCsvDesHistoriquesIndicateursUseCase.integration.test.ts`, `RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2.integration.test.ts`
- `src/server/indicateur-territoire-valeur-evenement/__tests__/infrastructure/PrismaIndicateur.integration.test.ts` et `PrismaIndicateurTerritoireValeurEvenementRepository.integration.test.ts`

**Interfaces :**
- Consomme : le client Prisma de la tâche 1.

- [ ] **Étape 1 :** dans chaque fichier, retirer les champs supprimés des fixtures (`fixtures.chantierTerritoire`, `fixtures.indicateurTerritoire`, `prisma.*.create`), ainsi que les variables et paramètres qui ne servaient qu'à eux :
  - `tauxMandat` de `CHANTIERS` dans `RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2` ;
  - `tauxMandat` de la boucle de `ExportCsvDesHistoriques…` ;
  - les arguments `ecart` et `taux_avancement_mandat` de `creerChantierAvecIndicateurNational`.
- [ ] **Étape 2 :** supprimer le test « renvoie un taux d'avancement nul quand celui du jalon n'est pas calculé, sans se rabattre sur le taux mandat » de `GetChantiersQuery.integration.test.ts`, ainsi que son `describe` s'il devient vide.
- [ ] **Étape 3 :** tests qui opposaient mandat et jalon :

  | Fichier | Avant | Après |
  |---|---|---|
  | `chantiers/…/PrismaIndicateurRepository` | helper `creerIndicateurAvecMandatEtJalons` et son commentaire « Valeurs mandat différentes… » | `creerIndicateurAvecJalons`, sans ce commentaire |
  | idem | « doit récupérer les valeurs du jalon demandé, et non celles du mandat » | « doit récupérer les valeurs du jalon demandé, et non celles d'un autre jalon » |
  | idem | « quand un territoire n'a pas le jalon demandé, doit renvoyer des valeurs vides sans se rabattre sur le mandat » | « … sans se rabattre sur un autre jalon » |
  | idem | « la dernière valeur d'avancement vient du dernier jalon, ni du jalon de la page ni du mandat » | « la dernière valeur d'avancement vient du dernier jalon, pas du jalon de la page » |
  | `GetChantiersEnRetardQuery` | « ne remonte pas un chantier dont seul l'écart mandat est <= -10 mais pas l'écart du jalon », avec son Given | « ne remonte pas un chantier dont l'écart du jalon est > -10 ». Given : « écart du jalon demandé au-dessus du seuil » |
  | idem | « remonte un chantier dont l'écart du jalon est <= -10 même si l'écart mandat ne l'est pas » | **supprimé** : sans mandat, c'est le doublon du premier test du fichier |
  | `GetChantiersEnDifficulteQuery` | helper `semerChantierOrageux({ ecartMandat, ecartJalon })` | `semerChantierOrageux({ ecartJalon })` |
  | idem | « remonte un chantier en difficulté dont seul l'écart mandat est <= -10 » | « remonte un chantier en difficulté qui n'est pas en retard au jalon » |
  | `ExportCsvDesHistoriques…` | Given « chaque chantier est en écart sur une seule source, le mandat et le jalon sélectionné contredisant le jalon par défaut » | « chaque chantier est en écart sur un seul jalon, le jalon sélectionné contredisant le jalon par défaut » |
  | `chantiers/…/PrismaChantierRepository` l.1090 | commentaire « Tous les départements ont taux_avancement_mandat null » | retiré |

  Ensuite, `git grep -n -i "mandat" -- 'src/**/*.test.ts' | grep -v valeur_precedente` ne doit plus trouver que la clé JSON de `GetEvolutionIndicateurTerritoireQuery.integration.test.ts` (et son commentaire).
- [ ] **Étape 4 :** `pnpm lint:tsc`. Attendu : plus d'erreur hors evals (traitées à la tâche 4).
- [ ] **Étape 5 :** `pnpm exec vitest run --project server-integration <les fichiers modifiés>`. Attendu : tout vert.

### Tâche 3 : seed e2e

**Fichiers :**
- Modifier : `tests/seed/public/chantier_territoire.csv`, `tests/seed/public/indicateur_territoire.csv`, `tests/seed/schema.sql` (l.1-17), `tests/seed/seed.sh` (le `\COPY` de `indicateur_territoire_valeur_evenement_taux_avancement`)
- Supprimer : `tests/seed/public/indicateur_territoire_valeur_evenement_taux_avancement.csv`
- Script jetable (hors dépôt) : `/private/tmp/claude-501/s/709066427827/scratchpad/retirer_colonnes_csv.py`

- [ ] **Étape 1 :** écrire le script `retirer_colonnes_csv.py <fichier> <colonne>…`.
  - Il découpe chaque ligne en champs **bruts**, en suivant les guillemets CSV (`""` échappé dans un champ entre guillemets) : le texte d'un champ conservé est recopié tel quel.
  - Il retire les champs dont l'en-tête porte l'un des noms donnés, puis réécrit le fichier.
  - Il refuse un champ qui s'étendrait sur plusieurs lignes, et un nombre de champs différent de l'en-tête.
- [ ] **Étape 2 :** l'appliquer :
  - `chantier_territoire.csv` : `taux_avancement_mandat date_taux_avancement_mandat ecart` ;
  - `indicateur_territoire.csv` : `taux_avancement_mandat taux_avancement_mandat_proposition valeur_cible_mandat date_valeur_cible_mandat valeur_actuelle_mandat date_valeur_actuelle_mandat`.
- [ ] **Étape 3 :**
  - retirer de `schema.sql` le bloc de commentaire et le `CREATE TABLE` / `ALTER TABLE … OWNER` de `indicateur_territoire_valeur_evenement_taux_avancement` ;
  - retirer de `seed.sh` la ligne `\COPY` de cette table ;
  - supprimer son CSV.
- [ ] **Étape 4 :** contrôle de structure. Pour chaque CSV, comparer son en-tête et le nombre de champs de chaque ligne à `SELECT string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema='public' AND table_name='<table>'` sur la copie migrée. Attendu : même nombre de colonnes sur toutes les lignes, et mêmes noms dans le même ordre. Seule exception, déjà présente : les deux derniers en-têtes de `chantier_territoire.csv` sont inversés par rapport à la base. Leurs valeurs valent toutes `{}`, donc on n'y touche pas.
- [ ] **Étape 5 :** `git diff --stat tests/seed`. Attendu : l'en-tête et chaque ligne de données modifiés une fois, sans autre changement de guillemets. Le contrôle : `git diff --word-diff tests/seed/public/indicateur_territoire.csv | head` ne montre que des suppressions.

### Tâche 4 : seeds d'evals

**Fichiers :**
- Modifier : `evals/seeds.ts` (l.65-66), `evals/3-scenarios/seedTerritoire.ts` (l.60-61), et tout autre fichier d'evals que `tsc` signale

- [ ] **Étape 1 :**
  - `evals/seeds.ts` : retirer `valeur_actuelle_mandat` et `valeur_cible_mandat`. Si le commentaire au-dessus (« Un indicateur chiffré… ») laisse croire que l'indicateur a une valeur actuelle, le préciser : l'indicateur n'a qu'une valeur initiale.
  - `seedTerritoire.ts` : retirer `ecart` et `taux_avancement_mandat` de `fixtures.chantierTerritoire`. Ceux de `fixtures.chantierTerritoireJalon` restent.
- [ ] **Étape 2 :** `pnpm lint:tsc`. Attendu : 0 erreur.
- [ ] **Étape 3 :** `pnpm exec vitest run evals/3-scenarios/mechanicalChecks.unit.test.ts` (et les tests d'evals que `tsc` a signalés). Attendu : vert. Ne pas lancer `pnpm eval`.

### Tâche 5 : vérification complète

- [ ] **Étape 1 :** `pnpm exec prettier --write <fichiers .ts modifiés>`.
- [ ] **Étape 2 :**
  ```bash
  git grep -nE "taux_avancement_mandat($|[^_])|date_taux_avancement_mandat($|[^_])|valeur_cible_mandat|valeur_actuelle_mandat|taux_avancement_mandat_proposition|indicateur_territoire_valeur_evenement_taux_avancement|df3_indicateur_unnest_va|stg_ppg_metadata__engagement|barometre\." -- . ':!src/database/prisma/migrations' ':!docs/superpowers'
  ```
  Attendu : seulement la clé JSON `taux_avancement_mandat` (CSV `indicateur_territoire.csv`, `GetEvolutionIndicateurTerritoireQuery.integration.test.ts`).
  Puis `git grep -nE "\becart\b" -- 'src/**/*.sql' 'src/**/*Repository.ts' 'src/**/*Query.ts' 'scripts/'`, à relire. Attendu : seulement des écarts de `chantier_territoire_jalon`.
- [ ] **Étape 3 :** avec le `DATABASE_URL` de la copie : `pnpm lint`, `pnpm test:server`, `pnpm test:client`. Attendu : vert. Seul échec toléré, préexistant : `MinistèreSQLRepository` (`ministere_pkey`).
- [ ] **Étape 4 :** `docker exec postgres-pilote-test dropdb -U postgres pilote_test_pr11`.
- [ ] **Étape 5 :** demander à Triko s'il veut l'e2e. Le `globalSetup` ressème la base e2e (`pilote_postgres_e2e`), avec la migration et les CSV. Commande : `pnpm test:e2e --reporter=list`. Échec préexistant : `gardes-panel-admin.spec.ts:82`.

### Tâche 6 : description de PR et commits (sur demande)

- [ ] **Étape 1 :** écrire la description dans `…/side-session-notes/local_2bd0c8d3-6f2b-4fd1-a0b9-cce9638aea00/pr11-description.md` :
  - titre : `refactor(ppg): supprime les colonnes mandat et le baromètre de la base` ;
  - sections Contexte, Changements, Tests, et **Déploiement** selon la décision 10 de la spec (prérequis, copilot, pendant, après) ;
  - les requêtes de contrôle en prod, en lecture seule, à copier :
    - contenu de `barometre`, tous types d'objets (`pg_depend` sur le schéma) ;
    - objets hors `barometre`, de tous types, qui dépendent du baromètre, des tables orphelines ou des colonnes supprimées (`pg_depend`, `deptype = 'n'`) ;
    - existence et type des trois tables orphelines ;
    - propriétaire de ces objets (les trois tables orphelines comprises) et de `_prisma_migrations` ;
  - en fin de description, la ligne d'attribution Claude Code.
- [ ] **Étape 2 :** sur accord de Triko seulement, deux commits :
  1. `refactor(ppg): supprime les colonnes mandat et le baromètre de la base`, avec la migration, le schéma, les tests, le seed e2e et les evals (un seul commit : le schéma sans les fixtures ne passe pas le lint) ;
  2. `docs(ppg): spec et plan de la migration qui supprime le mandat`.

  Push et PR, base `claude/mandat-code-mort-341ff6`, seulement sur demande.

---

### Révision du 2026-12-08 : le baromètre sort de la migration

Décision de Triko : une migration Prisma ne touche que des objets de `schema.prisma`. Les changements :

- le `DROP SCHEMA barometre` et les `DROP TABLE` de `df3.df3_indicateur_unnest_va` et `raw_data.stg_ppg_metadata__engagement` partent dans un script à usage unique de la PR 10 (`scripts/migration/20261208-supprime-barometre.sql`), lancé après le déploiement de son datajob ;
- le `DROP TABLE` de `public.indicateur_territoire_valeur_evenement_taux_avancement` disparaît : la table n'existe pas en prod, et le seed e2e qui la créait est retiré par cette PR ;
- la migration devient `20261203120000_supprime_colonnes_mandat` et commence par `indicateur_territoire`, la seule table que le baromètre peut bloquer : sans le script, elle échoue avant toute suppression ;
- titre de la PR et du commit : `refactor(ppg): supprime les colonnes mandat de la base` ;
- les contrôles prod sur le contenu de `barometre` passent dans la description de la PR 10. Ici restent les dépendances sur les colonnes supprimées et le contrôle `SELECT to_regnamespace('barometre')`, qui doit renvoyer NULL.

Vérification : sur une base jetable restaurée depuis le schéma de la démo, la migration seule échoue sur `indicateur_territoire` sans rien avoir supprimé, et passe après le script.

### Révision du 2026-12-08 (bis) : le retrait dans dbt rejoint cette PR

Décision de Triko : la PR 12 (#2871) est découpée, et sa partie sur les colonnes de cette migration arrive ici (décision 11 de la spec). La partie tendance part dans la PR 14 (#2866), avec sa migration. Les changements :

- `chantier_territoire.sql` ne produit plus `taux_avancement_mandat`, `date_taux_avancement_mandat` ni `ecart`, et perd la CTE `mediane_par_chantier`. `ta_ch_today` et `ta_ch_prev_month` restent pour la tendance et le TA précédent ;
- `indicateur_territoire.sql`, la doc `models/df3/schema.yml`, la fixture de `GetEvolutionIndicateurTerritoireQuery` et `indicateur_territoire.csv` : comme dans #2871, la clé JSON comprise. Elle n'est donc plus une exception du `git grep` ;
- la spec et le plan de #2871 rejoignent ceux de cette PR, avec une note de découpage ;
- ordre de déploiement : l'appli (migration), puis le datajob. Dans l'autre sens, le `MERGE` échoue à chaque run horaire jusqu'à la migration ;
- titre de la PR et du commit de code : `refactor(ppg): supprime les colonnes mandat de la base et du dbt`.

Vérification : comparaison avant/après de `chantier_territoire` sur `pilote_demo` en lecture seule (20 280 lignes, 0 écart) ; `indicateur_territoire` identique à #2871, déjà comparé ; `dbt parse`, `sqlfluff lint` des deux modèles ; `pnpm test:server` sur une copie de la base de test (2 626/2 626).
