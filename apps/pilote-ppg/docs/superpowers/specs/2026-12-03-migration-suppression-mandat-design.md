# PR 11 : suppression des colonnes mandat, en base et dans le dbt

Date : 2026-12-03
Plan d'ensemble : `docs/superpowers/plans/2026-12-02-suppression-mandat-plan-pr.md` (non versionné), sections « Colonnes concernées », « Contraintes de déploiement » et « PR 11 ».
Base : PR 8 (#2860, branche `claude/mandat-code-mort-341ff6`, commit e1760bbce).

## Intention

Depuis la PR 8, l'app ne lit ni n'écrit plus aucune colonne mandat. Cette PR supprime ces colonnes en base. Elle met à jour en même temps tout ce qui en dépend : le schéma Prisma, le seed e2e, les fixtures de tests et les seeds d'evals.

Depuis le 2026-12-08, elle retire aussi ces colonnes des deux modèles dbt d'exposition (décision 11). Ce retrait était la PR 12 (#2871), découpée entre cette PR et la PR 14 (#2866).

## Objectifs

- Une migration Prisma supprime :
  - les colonnes `indicateur_territoire` : `taux_avancement_mandat`, `taux_avancement_mandat_proposition`, `valeur_cible_mandat`, `date_valeur_cible_mandat`, `valeur_actuelle_mandat`, `date_valeur_actuelle_mandat` ;
  - les colonnes `chantier_territoire` : `taux_avancement_mandat`, `date_taux_avancement_mandat`, `ecart`.
- `schema.prisma` décrit la base après migration.
- Le dbt ne produit plus ces 9 colonnes, ni la clé `taux_avancement_mandat` du JSON `evolution_avancement` (décision 11).
- Après la PR, un `git grep` de ces colonnes ne trouve plus que les migrations et les docs `docs/superpowers`. Une exception reste volontairement : `taux_avancement_mandat_valeur_precedente` et sa date, gardées jusqu'à la PR 14.
- La description de PR porte une section déploiement complète : prérequis, effet sur copilot, vérifications à faire en prod, suites.

## Non-objectifs

- dbt : le baromètre (PR 10) ; la tendance et le TA précédent de `chantier_territoire`, que la PR 14 supprime en base et du dbt ; la chaîne de calcul du mandat (`compute_ta_ch`, `get_vcg`…), retirée par #2882.
- Les relations dbt orphelines (schéma `barometre`, `df3.df3_indicateur_unnest_va`, `raw_data.stg_ppg_metadata__engagement`) : décision du 2026-12-08, ce ne sont pas des objets Prisma. Un script à usage unique de la PR 10 les supprime (`scripts/migration/20261208-supprime-barometre.sql`). Il devient un prérequis de cette migration.
- `public.indicateur_territoire_valeur_evenement_taux_avancement` : elle n'existe pas en prod (retirée de dbt en janvier 2026, #1848). Seul le seed e2e la créait encore : on retire ce seed, sans `DROP`.
- `tendance`, `tendance_int_index` et `*_valeur_precedente` : PR 14.
- Le commentaire de `metadata_engagement` dans `schema.prisma` : corrigé par la PR 10. Le toucher ici créerait un conflit.
- copilot : l'équipe copilot s'adapte elle-même. Les PR 9a et 9b ne sont pas faites.

## Anti-objectifs

- Aucun changement visible dans l'app après le déploiement.
- Aucune écriture sur la base démo (`postgres-pilote-demo`) ni sur la base de test partagée (`postgres-pilote-test`, base `postgres`) : d'autres sessions en dépendent.

## Approches (déploiement)

| Approche | Décision |
|---|---|
| **Un seul déploiement** : migration et `schema.prisma` dans la même PR | **Retenue** (Triko, 2026-12-03). C'est ce qui a été fait le 2026-06-11 pour d'autres colonnes de `chantier_territoire` (`20260611100606_refactor_responsables_chantiers`). |
| Deux déploiements : d'abord `schema.prisma` sans les colonnes, puis la migration | Écartée. Elle évite les erreurs pendant la bascule, mais ajoute une PR et une mise en prod à une chaîne déjà très ordonnée. Entre les deux, un `prisma migrate dev` en local générerait un `DROP` parasite. |

Conséquence acceptée : `prisma migrate deploy` tourne à la fin de `pnpm build`, pendant que les anciens conteneurs Scalingo servent encore. Leur client Prisma lit toutes les colonnes dès qu'une requête utilise un `include` ou n'a pas de `select`. On en compte une dizaine sur ces deux tables : indicateurs de la page chantier, fiches conducteur et territoriale, rapport détaillé, `GetChantiersQuery`. Ces écrans renvoient donc des erreurs de la migration jusqu'à la bascule des conteneurs, soit quelques minutes. On déploie à une heure calme, et loin de :00 (run horaire dbt), pour que les `ALTER TABLE` n'attendent pas un verrou du `MERGE`.

## Décisions

### 1. Vérifications faites sur la base démo (copie de prod du 2026-11-20, lecture seule)

- Le schéma `barometre` ne contient que 4 vues dbt (`baro_meta_chantiers`, `baro_meta_engagement`, `baro_meta_indicateurs`, `tous_indicateurs`). Aucune table, fonction ni type, et aucun objet hors du schéma ne dépend de ces vues. Le `CASCADE` n'emporte donc que ces 4 vues.
- Sur les colonnes supprimées, la seule dépendance est la vue `barometre.tous_indicateurs`. Il n'y a ni index, ni trigger, ni statistique étendue, ni fonction qui les cite.
- `df3.df3_indicateur_unnest_va` (304 935 lignes) et `raw_data.stg_ppg_metadata__engagement` (5 lignes) existent, et ce sont des tables. Seules des vues du baromètre en dépendent.
- `public.indicateur_territoire_valeur_evenement_taux_avancement` n'existe pas sur la démo. Avant sa suppression de dbt en janvier 2026 (#1848), c'était un modèle `exposition`, donc une table. `DROP TABLE IF EXISTS` convient.
- Tous ces objets appartiennent au rôle `pilote`, comme `_prisma_migrations` : le rôle qui lance la migration en est propriétaire.

### 2. Ce que dbt supprime déjà de lui-même après la PR 10

Les matérialisations `table` et `view` de dbt-postgres renomment l'ancienne relation en `__dbt_backup`, puis la suppriment avec `DROP … CASCADE`. Chaque run emporte donc les vues qui en dépendent. Aujourd'hui, `7_exposition.sh` les recrée dans la foulée (`--select … barometre`).

Une fois la PR 10 déployée, plus rien ne recrée ces vues. Dès le premier run horaire (`dbt run --select staging`), dbt supprime :
- `baro_meta_chantiers`, qui dépend de `stg_ppg_metadata__chantiers` (table) ;
- `baro_meta_indicateurs`, qui dépend de `stg_ppg_metadata__indicateurs` et `__parametrage_indicateurs` (vues) ;
- `tous_indicateurs`, qui dépend de `stg_ppg_metadata__zones` (table) et `stg_ppg_metadata__indicateurs`.

Seule `baro_meta_engagement` survit, parce que sa source `stg_ppg_metadata__engagement` n'est plus reconstruite. Le script de la PR 10 (`DROP SCHEMA IF EXISTS … CASCADE`) couvre les deux cas : vues encore là, ou déjà supprimées.

**Conséquence pour copilot** : la disparition de `baro_meta_chantiers` arrive avec la **PR 10**, pas avec la PR 11 (voir décision 10).

### 3. dbt après la migration

- `chantier_territoire` et `indicateur_territoire` sont en `incremental` avec `incremental_strategy='merge'`, sans `on_schema_change` (donc `ignore`).
- Dans ce cas, la matérialisation incrémentale de dbt-core prend `dest_columns` dans la table **cible** (`adapter.get_columns_in_relation(existing_relation)`). Le `MERGE` ne cite donc que les colonnes présentes en base. Une colonne que dbt produit encore après le `DROP` est ignorée, sans erreur.
- Aucun autre modèle dbt ne lit les colonnes supprimées, hormis le baromètre et `df3_indicateur_unnest_va`, retirés par la PR 10.
- Dans l'autre sens, une colonne que la table a encore et que dbt ne produit plus fait échouer le `MERGE`, à chaque run horaire, et tout le territorial en aval avec lui.
- D'où l'ordre de déploiement de cette PR : l'appli d'abord (la migration passe à la fin de son build), puis le datajob (décision 11).

### 4. La migration

Nom : `20261203120000_supprime_colonnes_mandat`, après la dernière migration de `dev` et de la pile (`20261202130000_nouveaute_version_albert`). Elle s'appelait `…_supprime_mandat_et_barometre` jusqu'au 2026-12-08, quand le baromètre en est sorti.

```sql
-- Colonnes mandat : remplacées par les jalons annuels. tendance, tendance_int_index et
-- *_valeur_precedente restent (encore calculées sur le mandat par dbt).
--
-- Prérequis : scripts/migration/20261208-supprime-barometre.sql lancé sur la base. Sinon la vue
-- barometre.tous_indicateurs bloque le premier ALTER TABLE, et la migration échoue avant toute
-- suppression.
ALTER TABLE "public"."indicateur_territoire"
  DROP COLUMN "taux_avancement_mandat",
  DROP COLUMN "taux_avancement_mandat_proposition",
  DROP COLUMN "valeur_cible_mandat",
  DROP COLUMN "date_valeur_cible_mandat",
  DROP COLUMN "valeur_actuelle_mandat",
  DROP COLUMN "date_valeur_actuelle_mandat";

ALTER TABLE "public"."chantier_territoire"
  DROP COLUMN "taux_avancement_mandat",
  DROP COLUMN "date_taux_avancement_mandat",
  DROP COLUMN "ecart";
```

- `indicateur_territoire` passe en premier. C'est la seule table que le baromètre peut bloquer : si le script a été oublié, la migration échoue sur sa première instruction, donc sans rien avoir supprimé. Il reste à marquer la migration comme annulée (`prisma migrate resolve --rolled-back 20261203120000_supprime_colonnes_mandat`), à lancer le script et à redéployer.
- Pas de `CASCADE` sur les colonnes. Si la prod porte une dépendance que la démo n'a pas, la migration doit échouer plutôt que supprimer en silence un objet inconnu.
- Pas de `IF EXISTS` sur les colonnes : elles existent partout où la migration passe.
- Pas de `lock_timeout` : une migration en échec bloque les déploiements suivants (P3009) jusqu'à un `prisma migrate resolve` manuel en prod. On préfère éviter l'heure du run dbt.

### 5. `schema.prisma`

On retire les 9 champs à la main, sans `prisma format` (le fichier n'est pas formaté en amont, et le diff resterait illisible). L'alignement des colonnes voisines ne bouge pas.

Contrôle : sur une base où la migration est passée, `prisma migrate diff` (de la base vers `schema.prisma`) ne doit montrer que les dérives déjà connues (clés étrangères de `metadata_perimetres` et `metadata_ppgs`).

### 6. Seed e2e

- `tests/seed/public/chantier_territoire.csv` et `indicateur_territoire.csv` : colonnes retirées **par nom**, par un script qui garde le texte brut de chaque champ (pas de réécriture du guillemetage). Le `\COPY` est positionnel. En base, l'ordre des colonnes retirées correspond à l'en-tête du CSV (vérifié sur la base de test). Ce n'est pas le cas des deux dernières colonnes de `chantier_territoire.csv`, inversées dans l'en-tête, mais elles valent toutes deux `{}` et ne sont pas touchées.
- `tests/seed/schema.sql` : retrait du bloc qui crée `indicateur_territoire_valeur_evenement_taux_avancement`. Il recréerait la table après la migration. Le bloc de `raw_data.metadata_chantier_meteos` reste.
- `tests/seed/seed.sh` : retrait du `\COPY` de cette table.
- Suppression de `tests/seed/public/indicateur_territoire_valeur_evenement_taux_avancement.csv` (en-tête seul).

### 7. Fixtures et tests

`tsc` repère toutes les fixtures Prisma qui écrivent une colonne supprimée. Règles :

- **Fixture simple** : on retire le champ. Comme plus aucun code ne lit ces colonnes depuis la PR 8, le résultat des tests ne change pas.
- **Test qui opposait le mandat au jalon** (« … et non celles du mandat », « sans se rabattre sur le mandat », « seul l'écart mandat… ») : on retire le volet mandat.
  - Si le test garde un sens propre (jalon demandé contre autre jalon, seuil sur l'écart du jalon), on le garde, avec un titre et un commentaire Given qui ne parlent plus du mandat.
  - S'il devient le doublon d'un autre test du fichier, on le supprime.
- Le test « … sans se rabattre sur le taux mandat » de `GetChantiersQuery.integration.test.ts` est supprimé : il est devenu sans objet.
- La clé JSON `taux_avancement_mandat` sort de la fixture de `GetEvolutionIndicateurTerritoireQuery.integration.test.ts`, avec son commentaire. Le test garde son objet (tri, et taux du jalon quand il existe).

### 8. Seeds d'evals

- `evals/seeds.ts` : retrait de `valeur_actuelle_mandat` et `valeur_cible_mandat`. L'indicateur garde sa valeur initiale. Aucun outil d'Albert ne lisait ces valeurs : les valeurs d'indicateur viennent de `indicateur_territoire_jalon`. Le résultat des evals ne change donc pas. Le commentaire « Un indicateur chiffré » est ajusté si besoin.
- `evals/3-scenarios/seedTerritoire.ts` : retrait de `taux_avancement_mandat` et de `ecart` (`chantier_territoire.ecart`). L'écart du jalon reste.
- `tsc` couvre les autres fichiers d'evals qui passeraient `ecart` à `fixtures.chantierTerritoire`.
- On ne lance pas `pnpm eval`.

### 9. Vérification

- **Base** : copie de la base de test partagée (`createdb` + `pg_dump | psql`), migration appliquée par `prisma migrate deploy` avec `DATABASE_URL` vers la copie. Les tests tournent sur cette copie, qu'on supprime à la fin. On n'applique pas la migration sur la base partagée : elle casserait les tests des autres sessions, dont la branche `dev`.
- **Commandes** : `pnpm lint`, `pnpm test:server`, `pnpm test:client`. Échec préexistant connu : `MinistèreSQLRepository` (contrainte `ministere_pkey`).
- **Schéma de prod** (ajout du 2026-12-08) : sur une base jetable restaurée depuis le schéma de la démo, la migration seule échoue sur `indicateur_territoire` sans rien avoir supprimé. Après le script de la PR 10, elle passe.
- **Seed e2e** : contrôle de structure (en-tête et nombre de champs par ligne égaux aux colonnes de la table migrée). L'e2e complet se lance seulement si Triko le demande.
- **dbt** : voir la décision 11.

### 10. Description de PR : section déploiement

- **Prérequis**, à remplir dans l'ordre :
  - PR 1 à 8 déployées (elles sont sous cette PR dans la pile) ;
  - PR 10 déployée. Sinon, chaque run horaire recrée le baromètre, `tous_indicateurs` échoue sur les colonnes supprimées, et `7_exposition.sh` saute `2_delete_flag_true.sql` ;
  - script de la PR 10 lancé sur l'environnement. Contrôle : `SELECT to_regnamespace('barometre')` renvoie NULL ;
  - équipe copilot prévenue, et son import corrigé (point suivant).
- **copilot** (lecture de `origin/main`, 9c9835c, le 2026-12-03 ; aucune branche n'a encore rien adapté) :
  - **Bloquant, et dès la PR 10** : `sources/pilote/store.py` importe `barometre.baro_meta_chantiers` en premier, et la boucle de `sources/pilote/utils.py` n'attrape aucune exception. Si la vue manque, la réflexion SQLAlchemy lève une erreur, et **tout l'import Pilote** du DAG `pilote_refresh` (trois fois par jour) échoue. Il y a un retry et une notification Tchap, les modèles dbt en aval ne tournent pas, et toutes les sources `pilote_*` finissent en alerte de fraîcheur. Correctif minimal : retirer `baro_meta_chantiers` de `store.py`, puis `"barometre"` de `models.py`, dans cet ordre. `marts__chantier_sans_engagement` peut se reconstruire depuis `stg_ppg_metadata__chantiers.nom_engagement` et `est_barometre`, déjà importés. La source `pilote_barometre` et `stg__baro_meta_chantiers` sont à retirer aussi.
  - **Sans erreur, mais faux ou vide** : l'import dlt réfléchit les colonnes à chaque passage. Comme il n'a pas de `schema_contract`, une colonne disparue reste en destination, remplie de NULL, sans aucune alerte. Aucun test dbt ne porte sur ces colonnes. Après la PR 11 :
    - `marts__completude_quali_chantier` et `marts__completude_quali_territoire` : `ta_disponibles` et `completude_ta` à 0 partout ;
    - `marts__fdr_date_derniere_va_2025` : toutes les dates de VA à NULL ;
    - `at__vi_later_va` : vide (le contrôle d'anomalie ne remonte plus rien) ;
    - `int_categorisation_ta` : toutes les lignes `tag` tombent en `'vide'` ;
    - `chantier_territoire_ta_par_jalon`, `marts__ta_synthese` et `legacy/int__all_ta_territoires` (gardé pour Metabase) : colonnes mandat et écart à NULL, sans changement du nombre de lignes ;
    - staging et intermediate : colonnes à NULL.
  - **Piège** : un rechargement forcé (`--force`) de `chantier_territoire` ou `indicateur_territoire` côté copilot recréerait ces tables sans les colonnes, et les vues staging tomberaient en « column does not exist ».
  - La clé JSON `taux_avancement_mandat` de `evolution_avancement` disparaît au premier run du datajob de cette PR. copilot la recopie (`stg__pilote_indicateur_territoire`, `int__indicateur_territoire`, `int__indicateur_territoire_jalon`) sans en lire les clés.
  - `tendance` et `*_valeur_precedente` restent jusqu'à la PR 14.
- **Vérifications en prod, en lecture seule, avant de déployer** : les requêtes de la décision 1, prêtes à copier (contenu de `barometre`, dépendances hors baromètre sur les colonnes et tables, existence des tables orphelines, propriétaire des objets).
- **Pendant** :
  - l'appli d'abord : quelques minutes d'erreurs sur les écrans cités plus haut. Déployer à une heure calme, loin de :00 ;
  - puis le datajob, une fois la migration passée, loin de :00 lui aussi. Dans l'autre ordre, chaque run horaire échoue jusqu'à la migration (décision 3). Il se rétablit seul ensuite.
- **Après** :
  - PR 14 (#2866) : la tendance et le TA précédent, en base et dans le dbt ; puis #2882 : la chaîne de calcul du mandat ;
  - `scripts/ddp_restore.sh` échoue en local tant que la prod n'a pas le même schéma : le dump de prod est en `--data-only`, et `chantier_territoire` et `indicateur_territoire` n'y ont pas les mêmes colonnes qu'en local ;
  - l'environnement Scalingo de dev passe la migration dès que la pile est mergée sur `dev`. Le même prérequis PR 10 vaut pour lui.

### 11. dbt (ajout du 2026-12-08, ex-PR 12)

Décision de Triko du 2026-12-08 : la PR 12 (#2871) est découpée. Ce qui porte sur les colonnes de cette migration rejoint cette PR. Ce qui porte sur celles de la PR 14 (tendance, TA précédent) part dans la PR 14 (#2866), avec la migration qui les supprime. #2871 est fermée.

- `models/exposition/chantier/chantier_territoire.sql` :
  - retirer `taux_avancement_mandat`, `date_taux_avancement_mandat` et `ecart` ;
  - retirer la CTE `mediane_par_chantier` et sa jointure, qui ne servaient qu'à `ecart` ;
  - garder `ta_ch_today` et `ta_ch_prev_month` : ils calculent encore `tendance`, `tendance_int_index` et `taux_avancement_mandat_valeur_precedente` (et sa date).
- `models/exposition/indicateur/indicateur_territoire.sql` :
  - retirer `valeur_cible_mandat`, `date_valeur_cible_mandat`, `taux_avancement_mandat`, `taux_avancement_mandat_proposition`, `valeur_actuelle_mandat` et `date_valeur_actuelle_mandat` ;
  - retirer les jointures `get_vcg` et `get_last_vaca`, qui n'alimentaient que ces colonnes. `get_last_vaca` reste un modèle : `get_date_pro_maj_indic` le lit ;
  - retirer la clé `taux_avancement_mandat` du JSON `evolution_avancement`. Ses lecteurs dans l'appli ne lisent que `date`, `valeur` et `taux_avancement_jalon` : rien ne change à l'écran ni dans les exports.
- `models/df3/schema.yml` : les descriptions de `get_vcg`, `compute_ta_indic.tag`, `compute_ta_ch` et `tag_ch` disent ce que ces modèles alimentent encore (tendance et TA précédent de `chantier_territoire`, `possede_taux_avancement_*` de `chantier_identite`), et que copilot lit `tag`, `vcg` et `vacg`.
- Appli : la clé JSON sort de `tests/seed/public/indicateur_territoire.csv` (45 lignes) et de la fixture de `GetEvolutionIndicateurTerritoireQuery.integration.test.ts`.

Vérifications :

- **Aucun résultat ne change** : l'ancienne et la nouvelle version de chaque modèle, compilées par `dbt compile` (cible duckdb `local`), exécutées en lecture seule sur `pilote_demo`. Même nombre de lignes, `EXCEPT ALL` vide dans les deux sens sur les colonnes gardées.
  - `chantier_territoire` : 20 280 lignes de chaque côté, 0 écart (dont 7 473 tendances et 7 107 TA précédents non nuls) ;
  - `indicateur_territoire` : même code que #2871, déjà comparé à 0 écart, JSON compris (ancien JSON privé de la clé, élément par élément). La PR 14 ne touche pas ce modèle.
- `dbt parse` et `sqlfluff lint` des deux modèles, comme la CI.
- `pnpm test:server` sur une copie de la base de test : 2 626/2 626.
