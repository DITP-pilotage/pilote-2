# PR 12 : le dbt ne produit plus les colonnes mandat (plan d'implémentation)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** les modèles `chantier_territoire` et `indicateur_territoire` ne produisent plus les colonnes que les migrations des PR 11 et 14 ont supprimées, ni la clé JSON `taux_avancement_mandat`, et aucun autre résultat ne change.

**Architecture :** on retire des colonnes, des CTE et des jointures dans deux modèles d'exposition dbt. La preuve vient d'une comparaison avant/après : les deux versions compilées s'exécutent en lecture seule sur `pilote_demo`, une copie de la prod. Côté appli, seuls une fixture de test et le seed e2e changent.

**Tech Stack :** dbt 1.11 (`uv run`, cible duckdb `local` pour compiler), PostgreSQL (conteneur `postgres-pilote-demo`, base `pilote_demo`), sqlfluff 4.2, Vitest.

**Spec :** `apps/pilote-ppg/docs/superpowers/specs/2026-12-07-dbt-retrait-colonnes-mandat-design.md`

> **Révision du 2026-12-08 : PR découpée, #2871 fermée.** Décision de Triko : ce qui porte sur les colonnes de la PR 11 (les 9 colonnes, la CTE `mediane_par_chantier`, les jointures `get_vcg` et `get_last_vaca`, la clé JSON, la doc, la fixture et le seed) rejoint #2864 (décision 11 de sa spec), qui retire ainsi ses colonnes en base et dans le dbt d'un seul coup. Ce qui porte sur celles de la PR 14 (`tendance`, `tendance_int_index`, le TA précédent, les CTE `ta_ch_today` et `ta_ch_prev_month`) part dans la PR 14 (#2866), avec la migration qui les supprime. Ce document garde l'analyse : les lecteurs du JSON, et l'inventaire pour la PR de nettoyage.

## Global Constraints

- Pas de commit, de push ni de PR sans demande explicite de Triko.
- `pilote_demo` : lecture seule (`PGOPTIONS="-c default_transaction_read_only=on"`). Aucun `dbt run`, aucun `sqlfluff fix`.
- Base de test partagée (`postgres-pilote-test`, base `postgres`) : n'y appliquer aucune migration. Elle n'a pas les migrations des PR 11 et 14. Les tests serveur tournent sur une copie, avec l'accord de Triko (tâche 4).
- La chaîne de calcul du mandat reste (`get_vcg`, `compute_vacg`, `compute_vacp`, `merge_computed_values`, `compute_ta_indic`, `compute_ta_ch`, `get_max_date_vaca_ch`, `get_last_vaca`) : ne pas la modifier.
- Textes, commentaires et doc en français.
- Scratchpad : `S=/private/tmp/claude-501/s/119604507536/scratchpad/pr12`. Projet dbt : `DM=apps/pilote-ppg-data-management`.

## Review Focus

1. **Une jointure retirée dupliquait des lignes.** `get_last_vaca` garde `RANK() = 1`, `get_vcg` aussi, et `compute_ta_ch` est joint par zone. Des ex aequo multiplieraient les lignes. Couvert par la comparaison du nombre de lignes, tâches 2 et 3.
2. **L'ordre des points de `evolution_avancement`.** Le nouveau JSON doit garder l'ordre des dates. Couvert par la comparaison élément par élément, avec `WITH ORDINALITY`, tâche 3.
3. **Le JSON vide.** `'[]'` quand l'indicateur n'a aucune VA. Couvert par le `COALESCE` de la comparaison, tâche 3.
4. **Une ligne du seed mal réécrite.** Le CSV est chargé par `\COPY` positionnel, et un guillemet cassé décalerait les colonnes. Couvert par un contrôle avec le module `csv` de Python (même nombre de lignes, même nombre de champs), tâche 4.
5. **Une colonne gardée retirée par erreur.** Couvert par `EXCEPT ALL` sur la liste explicite des colonnes gardées, et par la comparaison des en-têtes, tâches 2 et 3.

---

### Task 1 : compiler la référence « avant »

**Files :**
- Create : `$S/profiles/profiles.yml`, `$S/avant/chantier_territoire.sql`, `$S/avant/indicateur_territoire.sql`

**Interfaces :**
- Produces : les deux `SELECT` d'origine, exécutables sur Postgres, et la commande de compilation `compiler <dossier>` réutilisée aux tâches 2 et 3.

- [ ] **Step 1 : préparer l'outillage.** Dans `$DM` : `uv run dbt deps`. Écrire `$S/profiles/profiles.yml` : le profil `ditp_pilote_dbt`, cible `local`, `type: duckdb`, `path: $S/ditp_pilote.duckdb`. Le fichier duckdb ne doit pas apparaître dans le worktree.
- [ ] **Step 2 : compiler.** `uv run dbt compile --profiles-dir $S/profiles --target local --target-path $S/target --select chantier_territoire indicateur_territoire`. Copier les deux SQL de `$S/target/compiled/ditp_ppg_dbt/models/exposition/**` dans `$S/avant/`, en retirant le préfixe de base duckdb (`"ditp_pilote".`) pour que les noms soient `schéma.relation`.
- [ ] **Step 3 : vérifier que la référence s'exécute.** Lancer `SELECT count(*) FROM (<sql>) AS modele` sur `pilote_demo` (lecture seule, `statement_timeout = '900s'`) pour chacun des deux.
  Attendu : un nombre de lignes, sans erreur (environ 20 280 et 108 000 sur la démo, comme les tables).

### Task 2 : `chantier_territoire.sql`

**Files :**
- Modify : `$DM/models/exposition/chantier/chantier_territoire.sql`
- Create : `$S/apres/chantier_territoire.sql`, `$S/compare_chantier.sql`

**Interfaces :**
- Consumes : `$S/avant/chantier_territoire.sql` et la commande de compilation de la tâche 1.

- [ ] **Step 1 : écrire la comparaison.** `$S/compare_chantier.sql` : deux CTE `avant` et `apres`, avec le SQL compilé de chaque côté, puis trois résultats :
  - `count(*)` de chaque côté ;
  - `count(*)` de `(SELECT <colonnes gardées> FROM avant EXCEPT ALL SELECT <colonnes gardées> FROM apres)` ;
  - le même, dans l'autre sens.

  Colonnes gardées : `id, territoire_code, code_insee, maille, zone_id, territoire_nom, meteo, est_applicable, responsables_locaux_ids, coordinateurs_territoriaux_ids, derniere_maj_date_qualitative, meteo_int_index, donnees_maille_source, nombre_propositions_valeur_actuelle, nombre_propositions_valeur_actuelle_ponderee`.
- [ ] **Step 2 : modifier le modèle.**
  - Retirer les colonnes `taux_avancement_mandat`, `date_taux_avancement_mandat`, `taux_avancement_mandat_valeur_precedente`, `date_taux_avancement_mandat_valeur_precedente`, `tendance`, `tendance_int_index` et `ecart`.
  - Retirer les CTE `mediane_par_chantier`, `ta_ch_today` et `ta_ch_prev_month`, et leurs trois `LEFT JOIN`.
  - Garder l'ordre des autres colonnes et l'en-tête `-- depends_on`.
- [ ] **Step 3 : compiler `apres` et contrôler l'en-tête.** Compiler comme à la tâche 1, dans `$S/apres/`. Comparer les en-têtes : `SELECT * FROM (<apres>) LIMIT 0` doit renvoyer exactement les 15 colonnes gardées, dans l'ordre d'origine.
- [ ] **Step 4 : comparer.** Exécuter `$S/compare_chantier.sql` sur `pilote_demo`, en lecture seule.
  Attendu : deux nombres de lignes égaux, et `0`, `0`.

### Task 3 : `indicateur_territoire.sql`

**Files :**
- Modify : `$DM/models/exposition/indicateur/indicateur_territoire.sql`
- Create : `$S/apres/indicateur_territoire.sql`, `$S/compare_indicateur.sql`

**Interfaces :**
- Consumes : `$S/avant/indicateur_territoire.sql` et la commande de compilation de la tâche 1.

- [ ] **Step 1 : écrire la comparaison.** `$S/compare_indicateur.sql`, sur le modèle de la tâche 2, avec :
  - colonnes gardées : `id, chantier_id, maille, territoire_code, code_insee, zone_id, date_valeur_initiale, valeur_initiale, territoire_nom, est_applicable, ponderation_zone_declaree, ponderation_zone_reel, ponderation_zone_declaree_eval, ponderation_zone_reel_eval, est_a_jour, prochaine_date_maj, prochaine_date_maj_jours, tendance, prochaine_date_valeur_actuelle` ;
  - côté `avant`, `evolution_avancement` remplacé par l'ancien JSON privé de la clé, dans l'ordre :

    ```sql
    (SELECT COALESCE(jsonb_agg(point - 'taux_avancement_mandat' ORDER BY rang), '[]'::jsonb)
       FROM jsonb_array_elements(avant.evolution_avancement) WITH ORDINALITY AS points(point, rang))
    ```
  - côté `apres`, `evolution_avancement` tel quel ;
  - un quatrième résultat : le nombre de lignes `apres` dont `evolution_avancement::text LIKE '%taux_avancement_mandat%'`.
- [ ] **Step 2 : modifier le modèle.**
  - Retirer les colonnes `valeur_cible_mandat`, `taux_avancement_mandat`, `date_valeur_actuelle_mandat`, `valeur_actuelle_mandat`, `date_valeur_cible_mandat` et `taux_avancement_mandat_proposition`.
  - Retirer les jointures `get_vcg` (`gvcg`) et `get_last_vaca` (`last_vaca`), et la ligne `'taux_avancement_mandat', tag` du `JSONB_BUILD_OBJECT`.
  - Garder l'ordre des autres colonnes.
- [ ] **Step 3 : compiler `apres` et contrôler l'en-tête.** Comme à la tâche 2. Attendu : les 19 colonnes gardées, puis `evolution_avancement`, dans l'ordre d'origine.
- [ ] **Step 4 : comparer.** Exécuter `$S/compare_indicateur.sql` sur `pilote_demo`, en lecture seule, en tâche de fond (plusieurs minutes).
  Attendu : deux nombres de lignes égaux, puis `0`, `0`, `0`.

### Task 4 : documentation dbt, fixture et seed

**Files :**
- Modify : `$DM/models/df3/schema.yml` (descriptions de `get_vcg`, `compute_ta_indic.tag`, `compute_ta_ch` avec `tag_ch` et `valid_on`, `get_max_date_vaca_ch`)
- Modify : `apps/pilote-ppg/src/server/chantiers/__tests__/query/GetEvolutionIndicateurTerritoireQuery.integration.test.ts`
- Modify : `apps/pilote-ppg/tests/seed/public/indicateur_territoire.csv`

- [ ] **Step 1 : `schema.yml`.** Dans chacune des quatre descriptions, une phrase : « N'alimente plus aucune colonne exposée, sauf `chantier_identite.possede_taux_avancement_*` (via `compute_ta_ch.tag_ch`), jusqu'à la PR 13. » `tag_ch` perd « C'est cette valeur qui est remontée comme TA du chantier ». `valid_on` dit que la valeur `prev_month` n'est plus exposée (la tendance vient de `compute_tendance_ch_jalon`).
- [ ] **Step 2 : fixture.** Retirer `taux_avancement_mandat: 88` et le commentaire de deux lignes au-dessus. L'assertion ne change pas.
- [ ] **Step 3 : seed.** Retirer `, ""taux_avancement_mandat"": <valeur>` des 45 lignes qui le portent (valeur numérique ou `null`). Contrôle avec le module `csv` de Python, avant et après : même nombre de lignes (1 681), 20 champs partout, et `evolution_avancement` qui reste un JSON valide sans la clé. `git diff --stat` : 45 lignes modifiées.
- [ ] **Step 4 : environnement de l'appli.** À la racine du worktree : `pnpm install --frozen-lockfile`. Puis, dans `apps/pilote-ppg` : `pnpm exec dotenv run -f .env.test -- pnpm exec prisma generate`.
- [ ] **Step 5 : lint et tests client.** `pnpm exec dotenv run -f .env.test -- pnpm lint`, puis `pnpm test:client`. Attendu : vert.
- [ ] **Step 6 : tests serveur, sur une copie migrée (accord de Triko requis).**
  1. Créer `pr12_test` dans `postgres-pilote-test` : `createdb`, puis `pg_dump postgres | psql pr12_test`.
  2. Y appliquer les migrations : `prisma migrate deploy` avec `DATABASE_URL` vers la copie.
  3. Lancer `pnpm test:server` avec ce `DATABASE_URL`, puis supprimer la copie (`dropdb`).

  Attendu : vert, sauf l'échec préexistant connu de `MinistèreSQLRepository.integration.test.ts`, à signaler.

### Task 5 : projet dbt, comme la CI

- [ ] **Step 1 :** dans `$DM`, lancer `DBT_TARGET=local uv run dbt parse --profiles-dir $S/profiles`. Attendu : OK, avec autant de modèles qu'avant (aucun modèle retiré) et aucun nouvel avertissement.
- [ ] **Step 2 :** dans `$DM`, lancer `DBT_TARGET=local uv run sqlfluff lint models/`. Le profil par défaut crée le fichier duckdb dans `$DM` : le supprimer ensuite. Attendu : 0 violation.
- [ ] **Step 3 :** `git grep -n "taux_avancement_mandat\|valeur_cible_mandat\|valeur_actuelle_mandat\|mediane_par_chantier\|tendance_int_index" -- apps/pilote-ppg-data-management/models apps/pilote-ppg/tests/seed apps/pilote-ppg/src ':!*/migrations/*'`. Attendu : aucune ligne.

### Task 6 : description de PR et bilan

- [ ] **Step 1 :** écrire le brouillon de description dans le dossier de notes partagé (`pr12-description.md`). Il contient :
  - le contexte ;
  - ce qui disparaît ;
  - les chiffres de la comparaison ;
  - la section **Déploiement** de la spec : après les PR 11 et 14 en prod, et ce que copilot lit ;
  - ce qui reste pour la PR de nettoyage après la PR 13 ;
  - les vérifications.
- [ ] **Step 2 :** demander à Triko s'il veut les e2e (le seed change), et attendre sa demande pour commiter (spec, plan et code, comme les PR précédentes) et ouvrir la PR empilée sur #2866 : `refactor(data-management): …`.
