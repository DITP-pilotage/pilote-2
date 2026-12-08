# Nettoyage dbt de la chaîne mandat (plan d'implémentation)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** plus aucun modèle dbt ne calcule le mandat. 9 modèles disparaissent, 6 perdent des colonnes, `chantier_identite` perd les quatre `possede_*`, et une migration supprime les relations orphelines. Aucun résultat gardé ne change.

**Architecture :** on retire du SQL, sans rien y ajouter. Deux preuves :
- une comparaison avant/après, modèle par modèle, en lecture seule sur `pilote_demo` (mêmes entrées, même résultat, donc toute la chaîne est identique) ;
- un run complet du datajob sur une copie jetable de la démo, pour montrer qu'aucun modèle gardé ne lit une colonne retirée.

**Tech Stack :** dbt 1.11 (`uv run`, cible duckdb pour compiler, postgres pour la copie jetable), PostgreSQL (`postgres-pilote-demo`, `postgres-pilote-test`), Prisma (migration SQL), sqlfluff 4.2, Vitest.

**Spec :** `apps/pilote-ppg/docs/superpowers/specs/2026-12-07-dbt-nettoyage-chaine-mandat-design.md`

## Global Constraints

- Pas de commit, de push ni de PR sans demande explicite de Triko.
- `pilote_demo` : lecture seule (`PGOPTIONS="-c default_transaction_read_only=on"`). On n'y lance aucun `dbt run`, aucune migration et aucun `sqlfluff fix`.
- Écritures autorisées par Triko (2026-12-07), à supprimer à la fin :
  - `pilote_demo_nettoyage`, copie de `pilote_demo` dans `postgres-pilote-demo` ;
  - `pilote_test_nettoyage`, copie de `postgres` dans `postgres-pilote-test`.
- Ne pas toucher `pilote_demo_pr14`, laissée par une autre session.
- copilot (`/Users/tristanconti/Documents/copilot`) : lecture seule, sans `git fetch`.
- Colonnes gardées même mortes, parce qu'elles ne relèvent pas du mandat : `taa_courant`, `unbounded_taa_courant`, `vca_courant_date`, `vca_adate_date`. `compute_ta_indic_jalon` garde `vacp` et `date_valeur_proposition`.
- Textes, commentaires et doc en français.
- Variables :
  - `S=/private/tmp/claude-501/s/723654656216/scratchpad/nettoyage` ;
  - `DM=apps/pilote-ppg-data-management` ;
  - `PSQL_DEMO_RO` : `docker exec -i postgres-pilote-demo sh -c 'PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=1800s" psql -U "$POSTGRES_USER" -d pilote_demo -At -F"|" -v ON_ERROR_STOP=1'`.

## Review Focus

1. **Une jointure retirée dupliquait des lignes.** `merge_computed_values` joint `compute_vacp` et `get_vcg` sur l'indicateur et la zone seulement, sans la date. Une proposition en double, ou une VC ex aequo, multiplierait les lignes. Sur la démo, il n'y a aucun doublon. Couvert par la comparaison des nombres de lignes, tâche 3.
2. **Un modèle gardé lit une colonne retirée.** La comparaison lit les anciennes relations de la démo, qui ont encore toutes les colonnes : elle ne le verrait pas. Couvert par le run complet sur la copie jetable, tâche 6.
3. **`SELECT *` qui propage d'anciennes colonnes.** `compute_ta_indic` fait `computed_values.*`, et `get_last_vaca` fait `SELECT *`. L'en-tête réel des relations doit correspondre à la spec. Couvert par le contrôle des en-têtes sur la copie jetable, tâche 6.
4. **La migration rencontre un type ou un dépendant inattendu.** `DROP VIEW` sur une table échoue, et un dépendant hors `df3` bloque le `DROP` sans `CASCADE`. Couvert par la migration jouée sur la copie de la démo (même état que la prod), puis sur la base de test (où `df3` n'a pas ces relations), tâches 6 et 8.
5. **Le test unitaire rétabli échoue.** `test_get_date_pro_maj_indic_par_zone` est écrasé depuis longtemps. Couvert par `dbt test --select test_type:unit`, tâche 6. S'il échoue pour une raison étrangère à la PR : le signaler, ne pas le corriger.

---

### Task 1 : référence « avant » et outillage de comparaison

**Files :**
- Create : `$S/profiles/profiles.yml`, `$S/avant/*.sql`, `$S/comparer.sh`

**Interfaces :**
- Produces :
  - `compiler <dossier> <modèles…>` : compile les modèles et dépose un SQL exécutable sur Postgres par modèle dans `$S/<dossier>/<modèle>.sql` ;
  - `$S/comparer.sh <modèle> "<colonnes gardées>"` : affiche `lignes_avant|lignes_apres|avant_moins_apres|apres_moins_avant`.

- [ ] **Step 1 : outillage.** Dans `$DM` : `uv run dbt deps`. Écrire `$S/profiles/profiles.yml` : profil `ditp_ppg_dbt`, cible `local`, `type: duckdb`, `path: $S/ditp_pilote.duckdb`. Écrire `compiler` (fonction shell, dans `$S/outils.sh`) :
  - `DBT_TARGET=local uv run dbt compile --profiles-dir $S/profiles --target-path $S/target --select <modèles>` ;
  - copie de `$S/target/compiled/ditp_ppg_dbt/models/**/<modèle>.sql` vers `$S/<dossier>/` ;
  - retrait du préfixe de base duckdb (`"ditp_pilote".`) pour que les noms soient `schéma.relation`.
- [ ] **Step 2 : compiler la référence.** `compiler avant merge_computed_values compute_ta_indic get_last_vaca compute_ta_indic_jalon compute_ta_ch_jalon chantier_identite`.
- [ ] **Step 3 : écrire `comparer.sh`.** Il construit `WITH avant AS (<$S/avant/m.sql>), apres AS (<$S/apres/m.sql>)`, puis :
  - les deux `count(*)` ;
  - `count(*)` de `SELECT <cols> FROM avant EXCEPT ALL SELECT <cols> FROM apres`, et le même dans l'autre sens.

  Tout tient dans une seule requête, envoyée par `PSQL_DEMO_RO` : `NOW()` et `jalons_a_etudier` ont la même valeur des deux côtés.
- [ ] **Step 4 : la référence s'exécute.** Pour chacun des 6 SQL, `SELECT count(*) FROM (<sql>) AS modele` via `PSQL_DEMO_RO`.
  Attendu, sans erreur : `merge_computed_values` 394 764 lignes, `chantier_identite` environ 169. Noter les autres.
- [ ] **Step 5 : contrôle du comparateur.** `comparer.sh chantier_identite "<toutes les colonnes>"` avec `apres` = copie de `avant`. Attendu : `n|n|0|0`. Puis avec `apres` où `ate` et `statut` sont échangés dans le `SELECT`. Attendu : des écarts non nuls des deux côtés.

### Task 2 : `chantier_identite` sans les colonnes `possede_*`

**Files :**
- Modify : `$DM/models/exposition/chantier/chantier_identite.sql`, `$DM/models/exposition/chantier/schema.yml:63-70`

**Interfaces :**
- Consumes : `compiler`, `comparer.sh` (tâche 1).

- [ ] **Step 1 : modifier le modèle.**
  - Retirer les CTE `ch_maille_has_ta_pivot_clean`, `synthese_triee_par_date` et `ch_has_meteo`, leurs deux `LEFT JOIN` et les quatre colonnes `possede_*`.
  - Le dernier CTE gardé (`chantier_est_barometre`) se termine sans virgule.
  - L'ordre des autres colonnes ne change pas.
- [ ] **Step 2 : `schema.yml`.** Retirer les quatre entrées `possede_*`.
- [ ] **Step 3 : comparer.** `compiler apres chantier_identite`, puis `comparer.sh chantier_identite "id, nom, perimetre_ids, directeurs_administration_centrale, directions_administration_centrale, ministeres, ministeres_acronymes, directeurs_projet_ids, axe, ppg, est_barometre, est_territorialise, ate, statut, cible_attendue, mailles_applicables, conseiller_mail, a_supprimer"`.
  Attendu : `n|n|0|0`. Puis `SELECT * FROM (<apres>) AS m LIMIT 0` : exactement ces 18 colonnes, dans cet ordre.

### Task 3 : chaîne globale (mandat et TA proposé global)

**Files :**
- Delete : `$DM/models/df3/4_compute/compute_ta_ch.sql`, `get_max_date_vaca_ch.sql`, `compute_vacg.sql`, `compute_vacp.sql`
- Modify : `$DM/models/df3/4_compute/merge_computed_values.sql`, `compute_ta_indic.sql`, `get_last_vaca.sql`, `unit_tests.yml`, `$DM/models/df3/schema.yml`

**Interfaces :**
- Consumes : `compiler`, `comparer.sh` (tâche 1). `chantier_identite` ne lit plus `compute_ta_ch` (tâche 2).
- Produces : `get_vcg` n'est plus lu que par `compute_ta_indic_jalon` et `merge_computed_values_jalon` (tâche 4 les retire).

- [ ] **Step 1 : `merge_computed_values`.** Retirer `vacg`, `vacp`, `date_valeur_proposition`, `vcg`, `vcg_date` et les jointures `compute_vacg`, `compute_vacp` et `get_vcg`. Commentaire d'en-tête : « VACA, VCA, VIG ».
- [ ] **Step 2 : `compute_ta_indic`.** Retirer `unbounded_tag`, `unbounded_tap_global`, `unbounded_tap_courant`, `unbounded_tap_adate` et leurs quatre colonnes bornées. Garder `computed_values.*`.
- [ ] **Step 3 : `get_last_vaca`.** Le `SELECT` final ne renvoie que `indic_id`, `zone_id` et `metric_date AS date_valeur_actuelle`.
- [ ] **Step 4 : supprimer** `compute_ta_ch.sql`, `get_max_date_vaca_ch.sql`, `compute_vacg.sql` et `compute_vacp.sql`. Dans `unit_tests.yml`, retirer `test_compute_vacg`. Fusionner les deux blocs `version: 2` / `unit_tests:` en un seul : `test_get_date_pro_maj_indic_par_zone` en premier, le reste à la suite.
- [ ] **Step 5 : `models/df3/schema.yml`.**
  - Retirer les entrées `compute_vacp`, `compute_vacg`, `compute_ta_ch`, `get_max_date_vaca_ch` et la colonne `tag` de `compute_ta_indic`.
  - Dans la description de `compute_ta_indic`, retirer la formule et les règles du TAG.
  - Corriger `get_last_vaca` : seul `get_date_pro_maj_indic` le lit, pour la date de la dernière VA.
  - `get_vcg` reste documenté jusqu'à la tâche 4.
- [ ] **Step 6 : le projet se parse.** Dans `$DM` : `DBT_TARGET=local uv run dbt parse --profiles-dir $S/profiles`. Attendu : OK, aucun `ref` vers un modèle absent.
- [ ] **Step 7 : comparer.** `compiler apres merge_computed_values compute_ta_indic get_last_vaca`, puis :
  - `comparer.sh merge_computed_values "id, date_import, indic_id, zone_id, metric_date, vi, va, vc, vaca, vca_courant, vca_courant_date, vca_adate, vca_adate_date, vig, vig_date"` ;
  - `comparer.sh compute_ta_indic "<les 15 colonnes ci-dessus>, unbounded_taa_courant, unbounded_taa_adate, taa_courant, taa_adate"` ;
  - `comparer.sh get_last_vaca "indic_id, zone_id, date_valeur_actuelle"`.

  Attendu : `n|n|0|0` pour chacun, et 394 764 lignes pour `merge_computed_values`.

### Task 4 : chaîne par jalon (VACG, VCG et TAG des jalons)

**Files :**
- Delete : `$DM/models/df3/4_compute/vacg/` (trois modèles), `$DM/models/df3/4_compute/merge_computed_values_jalon.sql`, `$DM/models/df3/4_compute/get_vcg.sql`
- Modify : `$DM/models/df3/4_compute/compute_ta_indic_jalon.sql`, `compute_ta_ch_jalon.sql`, `$DM/models/df3/schema.yml`, `$DM/dbt_project.yml:102-103`

**Interfaces :**
- Consumes : `compiler`, `comparer.sh` (tâche 1).

- [ ] **Step 1 : `compute_ta_indic_jalon`.**
  - Retirer `vacg`, `date_vacg`, `vcg`, `vcg_date` et les jointures `get_last_vacg_jalon` et `get_vcg`.
  - Retirer `unbounded_tag`, `unbounded_tag_proposition`, `tag` et `tag_proposition`.
  - Garder `vacp`, `date_valeur_proposition`, `taa` et `taa_proposition`.
- [ ] **Step 2 : `compute_ta_ch_jalon`.** Retirer `vcg` des CTE `ta_zone_indic` et `ta_zone_indic_pond`, ainsi que `vcg_agg`.
- [ ] **Step 3 : supprimer** le dossier `vacg/`, `merge_computed_values_jalon.sql` et `get_vcg.sql`. Retirer de `dbt_project.yml` la variable `vcg_max_date` et son commentaire, puis l'entrée `get_vcg` de `models/df3/schema.yml`.
- [ ] **Step 4 : plus aucune trace.** `DBT_TARGET=local uv run dbt parse --profiles-dir $S/profiles`. Attendu : OK.
  Puis `git grep -nP "vacg|vcg|\btag\b|tag_|tap_|compute_vacp|get_max_date_vaca_ch|compute_ta_ch\b" -- $DM/models $DM/dbt_project.yml`. Attendu : seulement les paramètres de staging (`param_vacg_*`, `partitionne_vacg_par`, `vacg_operation`) et les descriptions qui disent que ces colonnes ont disparu.
- [ ] **Step 5 : comparer.** `compiler apres compute_ta_indic_jalon compute_ta_ch_jalon`, puis :
  - `comparer.sh compute_ta_indic_jalon "indic_id, zone_id, jalon, vaca, date_vaca, vig, vig_date, vca, vca_date, vacp, date_valeur_proposition, unbounded_taa, unbounded_taa_proposition, taa, taa_proposition"` ;
  - `comparer.sh compute_ta_ch_jalon "<toutes les colonnes de l'en-tête apres>"`. L'en-tête `apres` doit être celui d'`avant` privé de `vcg_agg` seulement.

  Attendu : `n|n|0|0` pour chacun.

### Task 5 : migration `DROP` et documentation

**Files :**
- Create : `apps/pilote-ppg/src/database/prisma/migrations/20261207140000_supprime_chaine_mandat_dbt/migration.sql`
- Modify : `$DM/README.md:189-240`

- [ ] **Step 1 : migration.** Un commentaire de tête, dans le style de `20261203120000` : les modèles ont été retirés du dbt, dbt ne supprime pas les relations, et rien hors de `df3` n'en dépend (vérifié sur une copie de prod). Puis, sans `CASCADE` et dans cet ordre :
  - les vues : `get_last_vacg_tous_jalons`, `get_last_vacg_jalon_nofill`, `compute_vacg`, `get_vcg`, `compute_vacp`, `get_max_date_vaca_ch` ;
  - les tables : `compute_ta_ch`, `get_last_vacg_jalon`, `merge_computed_values_jalon`.

  Chaque ordre : `DROP VIEW IF EXISTS "df3"."…";` ou `DROP TABLE IF EXISTS "df3"."…";`.
- [ ] **Step 2 : README.** Étape 3 : retirer la phrase sur la valeur cible globale. Étape 6 : retirer la ligne du taux global. Étape 7 : « taux d'avancement annuel du chantier ». Les noms de dossiers historiques (`3_fill_vi_vca_vcg`, `5_calcul_vaca_vacg`) ne changent pas.

### Task 6 : run complet sur une copie jetable de la démo

**Files :** aucun dans le dépôt.

**Interfaces :**
- Consumes : tout le code des tâches 2 à 5.

- [ ] **Step 1 : copie.** `docker exec postgres-pilote-demo createdb -U pilote pilote_demo_nettoyage`, puis `pg_dump -U pilote -d pilote_demo | psql -q -U pilote -d pilote_demo_nettoyage`, les deux dans le conteneur. N'utiliser `createdb -T pilote_demo` que si aucune session n'est ouverte sur `pilote_demo`.
- [ ] **Step 2 : migrations.** Jouer à la main, dans l'ordre, `20261207120000_supprime_possede_chantier_identite/migration.sql` puis `20261207140000_supprime_chaine_mandat_dbt/migration.sql`. La démo date du 2026-11-20 : si les migrations des PR 11 et 14 n'y sont pas, les jouer avant, dans l'ordre de leurs dossiers (vérifier d'abord les colonnes de `chantier_territoire` et `indicateur_territoire`).
  Attendu : aucune erreur. Les 9 relations n'existent plus (`to_regclass` NULL pour chacune).
- [ ] **Step 3 : datajob horaire, nouveau code.** Dans `$DM`, avec `PGHOST=localhost PGPORT=9988 PGUSER=pilote PGDATABASE=pilote_demo_nettoyage PGPASSWORD=…` et `DBT_TARGET=prod` :
  - `uv run dbt run --select staging` ;
  - `uv run dbt run --select intermediate` ;
  - `uv run dbt run --select exposition df3`.

  Ne pas jouer les scripts `scripts/sql/*` : ils ne touchent pas aux modèles étudiés. Ne rien notifier.
  Attendu : `Completed successfully`, avec le `MERGE` de `chantier_identite` compris.
- [ ] **Step 4 : état de la base.**
  - Les 9 relations n'existent toujours pas.
  - Les en-têtes (`information_schema.columns`, triés par `ordinal_position`) de `df3.merge_computed_values`, `df3.compute_ta_indic`, `df3.get_last_vaca`, `df3.compute_ta_indic_jalon` et `df3.compute_ta_ch_jalon` sont exactement les listes des tâches 3 et 4. Celle de `compute_ta_indic` est la liste de 19 colonnes de la tâche 3.
  - `public.chantier_identite` n'a plus de colonne `possede_*`.
- [ ] **Step 5 : tests unitaires dbt.** `uv run dbt test --select test_type:unit`, même environnement.
  Attendu : tout passe, `test_get_date_pro_maj_indic_par_zone` compris. Si ce dernier échoue pour une raison étrangère à la PR : noter l'erreur, le retirer du fichier et le signaler.
- [ ] **Step 6 : nettoyage.** `dropdb pilote_demo_nettoyage`, et suppression des fichiers temporaires copiés dans le conteneur.

### Task 7 : projet dbt, comme la CI

- [ ] **Step 1 : parse.** Dans `$DM` : `DBT_TARGET=local uv run dbt parse --profiles-dir $S/profiles`. Attendu : OK, avec 9 modèles de moins qu'avant et aucun nouvel avertissement (comparer avec un `dbt parse` lancé sur `972d6872a`).
- [ ] **Step 2 : sqlfluff.** Dans `$DM` : `DBT_TARGET=local uv run sqlfluff lint models/`. Attendu : 0 violation. Supprimer ensuite `$DM/ditp_pilote.duckdb`, qui n'est pas ignoré par git.
- [ ] **Step 3 : appli.** `git grep -nP "compute_ta_ch\b|get_vcg|compute_vacg|compute_vacp|get_max_date_vaca_ch|get_last_vacg|merge_computed_values_jalon" -- apps ':!*/docs/*'`. Attendu : seulement la nouvelle migration.

### Task 8 : vérifications de l'appli

- [ ] **Step 1 : environnement.** À la racine du worktree : `pnpm install --frozen-lockfile`. Puis, dans `apps/pilote-ppg` : `pnpm exec dotenv run -f .env.test -- pnpm exec prisma generate`.
- [ ] **Step 2 : lint.** `pnpm exec dotenv run -f .env.test -- pnpm lint`. Attendu : OK.
- [ ] **Step 3 : base de test jetable.** Dans `postgres-pilote-test` :
  - `createdb pilote_test_nettoyage`, puis `pg_dump postgres | psql pilote_test_nettoyage` ;
  - `DATABASE_URL=…/pilote_test_nettoyage pnpm exec prisma migrate deploy`.

  Attendu : les migrations de la pile passent, celle-ci comprise, même sans relation `df3`.
- [ ] **Step 4 : tests.** `DATABASE_URL=…/pilote_test_nettoyage pnpm test:server`, puis `pnpm test:client`.
  Attendu : vert, sauf l'échec préexistant connu de `MinistèreSQLRepository`, à signaler. Puis `dropdb pilote_test_nettoyage`.
- [ ] **Step 5 : e2e.** Demander à Triko s'il veut les lancer. La migration ne touche que `df3`, que le seed e2e ne contient pas.

### Task 9 : description de PR et bilan

- [ ] **Step 1 : brouillon.** Écrire la description dans le dossier de notes partagé (`pr-nettoyage-dbt-description.md`), au format de #2871. Sections :
  - contexte ;
  - ce qui disparaît (modèles, colonnes) ;
  - les chiffres de la comparaison et du run complet ;
  - ce qui reste en base, avec les deux anciens orphelins hors périmètre ;
  - déploiement : ordre, gate copilot en prod, requête de contrôle sur la prod (`relkind` des 9 relations, dépendants dans `pg_depend`), et SQL du `DROP` à rejouer à la main si un run horaire s'intercale ;
  - pour l'équipe copilot ;
  - vérifications.

  Titre : `refactor(data-management): retire du dbt la chaîne de calcul du mandat`.
- [ ] **Step 2 : commit et PR, seulement sur demande de Triko.** Un commit `docs(ppg)` pour la spec et le plan, puis un commit `refactor(data-management)` pour le code. PR empilée sur #2874 (base `claude/possede-taux-avancement-jalon-bc87e6`). #2874 ayant été rouverte en #2878 et mergée sur `dev`, la PR s'empile finalement sur #2871, haut de la pile.

---

### Révision du 2026-12-08 : la migration devient un script à usage unique

Décision de Triko : une migration Prisma ne touche que des objets de `schema.prisma`, et `df3` n'est pas dans ses `schemas`. La migration `20261207140000_supprime_chaine_mandat_dbt` est supprimée. Les mêmes `DROP`, dans le même ordre et dans une transaction, passent dans `apps/pilote-ppg/scripts/migration/20261208-supprime-chaine-mandat-dbt.sql`, lancé par `run_migration.sh` après le déploiement du datajob. Le « `DROP` à rejouer à la main » de la description de PR devient l'étape normale du déploiement.

Vérification : le script, joué sur une base jetable restaurée depuis le schéma de la démo, supprime les 9 relations et rien d'autre. Un second passage ne fait rien. Les tâches 6 et 8 restent valables : les `DROP` n'ont pas changé, et la base de test n'a pas ces relations.

### Révision du 2026-12-08 (bis) : #2871 découpée, la PR s'empile sur #2866

Décision de Triko : chaque PR qui supprime des colonnes en base les retire aussi du dbt. #2871 est fermée : ses colonnes de la PR 11 sont dans #2864, celles de la PR 14 (tendance, TA précédent) dans #2866. Cette PR s'empile donc sur #2866. Son contenu et son code final ne changent pas (identiques à 57b2be6aa). Seuls les commits sont refaits, et son diff ne porte plus sur `chantier_territoire`, `indicateur_territoire`, la fixture ni le seed.

