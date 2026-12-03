# PR 10 : retrait du baromètre du dbt

Date : 2026-12-03
Plan d'ensemble : `docs/superpowers/plans/2026-12-02-suppression-mandat-plan-pr.md` (non versionné), section « PR 10 ».
Base : `dev` (0c8a62291).

## Intention

Le schéma `barometre` n'est plus utilisé, et sa vue `tous_indicateurs` (`SELECT indicateur_territoire.*`) bloque les `DROP COLUMN` de la PR 11. Cette PR retire du projet dbt (`apps/pilote-ppg-data-management/`) les modèles du baromètre et ceux qui n'existent que pour lui, pour que le run horaire cesse de les recréer. dbt ne supprime pas les relations des modèles retirés : un script SQL à usage unique s'en charge, lancé à la main après le déploiement du datajob. Ce ne sont pas des objets Prisma, donc pas de migration Prisma (décision du 2026-12-08).

## Objectifs

- Supprimer :
  - `models/barometre/` : `baro_meta_chantiers`, `baro_meta_engagement`, `baro_meta_indicateurs`, `tous_indicateurs` et `schema.yml` ;
  - `models/df3/6_analytics/df3_indicateur_unnest_va.sql`, lu seulement par `tous_indicateurs`, et le dossier `6_analytics` qui devient vide ;
  - `models/staging/ppg_metadata/table/stg_ppg_metadata__engagement.sql`, lu seulement par `baro_meta_engagement` ;
  - la déclaration de source `ppg_metadata.metadata_engagement` dans `models/staging/import/sources.yml`. **Pas la table.**
- Mettre à jour :
  - `dbt_project.yml` : retirer la configuration du dossier `barometre` ;
  - `scripts/7_exposition.sh` : `dbt run --select exposition df3` ;
  - `scripts/README.md` : l'exemple de commande dbt passe sur `--select staging` ;
  - `DBT_RECOMMENDATIONS.md` : retirer toute la section « Analyse détaillée de la structure des modèles - Domaine Baromètre » ;
  - `models/staging/ppg_metadata/table/schema.yml` : la description de `nom_engagement` (« utilisé pour le baromètre ? ») dit que copilot la lit ;
  - `apps/pilote-ppg/src/database/prisma/schema.prisma` : supprimer le commentaire au-dessus de `model metadata_engagement`, qui annonce à tort sa suppression.
- Ajouter le script `apps/pilote-ppg/scripts/migration/20261208-supprime-barometre.sql`, lancé par `run_migration.sh` :
  - `DROP SCHEMA IF EXISTS barometre CASCADE` (le `CASCADE` n'emporte que ses vues) ;
  - `DROP TABLE IF EXISTS` de `df3.df3_indicateur_unnest_va` et `raw_data.stg_ppg_metadata__engagement`, sans `CASCADE` ;
  - dans une transaction, et rejouable.
- Élargir le README de `scripts/migration` à la suppression d'objets que Prisma ne gère pas.
- Le projet dbt reste valide (`dbt parse`) et le lint SQL de la CI passe.

## Non-objectifs

- Une migration Prisma : le schéma `barometre` et les deux tables n'appartiennent pas à `schema.prisma`.
- `raw_data.metadata_engagement` : l'appli s'en sert (référentiel des engagements, clé étrangère `fk_chantier_engagement` depuis `metadata_chantiers.engagement_short`).
- Les colonnes de staging `nom_barometre`, `description_barometre`, `est_barometre`, `partitionne_vacg_par`, `vacg_operation` et `nom_engagement`, que copilot importe ou que l'appli lit.
- Adapter copilot : son équipe s'en charge (PR 9a du plan). La description de PR lui donne ce qu'il faut.
- `apps/pilote-ppg/scripts/daily/reset_and_run_dj_colin.sh` : script personnel déjà périmé (anciens chemins), où la commande `--select barometre` est en commentaire.
- La migration `20261112000000_acces_lecture_seule_copilot` cite le schéma `barometre` : une migration jouée ne se modifie pas, et elle ignore un schéma absent.

## Anti-objectifs

- Toucher à un autre modèle dbt, à une colonne exposée ou au résultat d'un run, en dehors des relations retirées.
- Écrire dans une base partagée : pas de `dbt run`, pas de `sqlfluff fix`. Le script ne se joue que sur des bases jetables.

## Approches

| Approche | Décision |
|---|---|
| **Tout retirer d'un coup, déployer après copilot** | **Retenue.** C'est le plan. La PR 11 attend de toute façon copilot (colonnes mandat, PR 9b) : rien ne gagne à découpler la PR 10. |
| Garder `baro_meta_chantiers` (et `baro_meta_indicateurs`) jusqu'à l'adaptation de copilot | Écartée. Elle ajoute une PR dbt de plus et ne débloque rien. |
| Supprimer les relations dans la migration Prisma de la PR 11 | Écartée le 2026-12-08. Ce ne sont pas des objets Prisma. Et une migration Prisma part avec l'appli, alors que ce `DROP` n'a de sens qu'après le déploiement du datajob : avant, le run horaire recrée le baromètre. |

## Ce qui se passe en base après le déploiement

Vérifié dans le code de dbt-postgres 1.11 et dans `pg_depend` de la base démo (copie de prod) : dbt remplace une table ou une vue en renommant l'ancienne relation en `__dbt_backup`, puis en la supprimant avec `DROP … CASCADE`. Les vues qui en dépendent partent avec elle.

| Relation | Dépend de (reconstruit chaque heure par `5_staging.sh`) | Après le premier run horaire |
|---|---|---|
| `barometre.baro_meta_chantiers` | `raw_data.stg_ppg_metadata__chantiers` (table), `baro_meta_indicateurs` | **supprimée** par cascade |
| `barometre.baro_meta_indicateurs` | `raw_data.stg_ppg_metadata__indicateurs`, `__parametrage_indicateurs` (vues) | **supprimée** par cascade |
| `barometre.tous_indicateurs` | `stg_ppg_metadata__indicateurs` (vue), `stg_ppg_metadata__zones` (table) | **supprimée** par cascade |
| `barometre.baro_meta_engagement` | `raw_data.stg_ppg_metadata__engagement`, qui n'est plus reconstruite | reste, figée |
| `df3.df3_indicateur_unnest_va` | (table, aucune dépendance) | reste, figée |
| `raw_data.stg_ppg_metadata__engagement` | (table, aucune dépendance) | reste, figée |

Aujourd'hui, `7_exposition.sh` recrée les trois vues juste après le staging. Après la PR 10, plus rien ne les recrée. Le script supprime ce qui reste, et les trois vues si le run horaire n'est pas encore passé.

## copilot

Lu en lecture seule sur `origin/main` (9c9835c44, 2026-12-02, à jour avec GitHub).

- Parmi les relations que cette PR fige ou fait disparaître, copilot n'importe que `barometre.baro_meta_chantiers` (`sources/pilote/store.py`, `barometre_tables`). Il n'importe ni `df3_indicateur_unnest_va`, ni `stg_ppg_metadata__engagement`, ni `raw_data.metadata_engagement`.
- Il la lit dans `stg__baro_meta_chantiers` puis dans le mart `marts__chantier_sans_engagement`. La source `pilote_barometre` a une alerte de fraîcheur à 24 h.
- `load_select_tables_from_database` charge les tables une par une, celles du baromètre en premier. Pour une table absente, la réflexion SQLAlchemy de dlt lève `InvalidRequestError` (« Could not reflect »). Le script s'arrête : **tout l'import Pilote de copilot échoue**, pas seulement ce mart.
- Remplacement : `public.chantier_identite.est_barometre` joint à `raw_data.stg_ppg_metadata__chantiers.nom_engagement`, deux tables que copilot importe déjà. Sur la base démo : 59 chantiers des deux côtés, 0 écart, 1 chantier sans engagement.

## Ordre de déploiement

1. copilot ne lit plus `barometre.baro_meta_chantiers` (PR 9a), en production.
2. PR 10 (celle-ci). Elle peut être mergée sur `dev` avant, mais pas mise en production avant l'étape 1.
3. Le script, sur chaque environnement, une fois le datajob de la PR 10 déployé.
4. PR 11 (migration), une fois les PR 8, 9a, 9b et 10 déployées et le script lancé.

## Vérification

- `dbt parse` sur la cible duckdb `local` (aucune connexion Postgres).
- `sqlfluff lint models/` comme la CI (job `pilote-ppg-data-management: SQL lint`, cible `local`).
- `git grep` : plus aucune mention de `baro_meta`, `tous_indicateurs` (le modèle), `df3_indicateur_unnest_va`, `stg_ppg_metadata__engagement` ni de `--select … barometre` dans le projet dbt, hors docs `superpowers`.
- `schema.prisma` reste valide (`prisma validate` ou le lint de pilote-ppg).
- Script, sur une base jetable restaurée depuis le schéma de la démo : il supprime le schéma `barometre` et les deux tables, et rien d'autre (liste des relations avant et après). Un second passage ne fait rien et ne lève pas d'erreur.

## Laissé au builder

Rien d'ouvert : les fichiers et les textes à changer sont listés ci-dessus.
