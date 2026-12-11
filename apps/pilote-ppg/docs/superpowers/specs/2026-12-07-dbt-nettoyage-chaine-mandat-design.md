# Nettoyage dbt : plus rien ne calcule le mandat

Date : 2026-12-07
Plan d'ensemble : `docs/superpowers/plans/2026-12-02-suppression-mandat-plan-pr.md` (non versionné).
Base : PR 14 (#2866) depuis le 2026-12-08, haut de la pile (avant : PR 12, #2871, fermée). Elle contient la PR 13 (#2874, rouverte en #2878 et mergée sur `dev`). Écrite sur 972d6872a, tête de #2874.
Annoncée par #2871 (« Ce qui reste, et pourquoi ») et par la spec de la PR 13 (« PR de nettoyage dbt »).

> **Révision du 2026-12-08 : #2871 découpée et fermée.** Ses colonnes de la PR 11 sont retirées du dbt dans #2864, celles de la PR 14 (tendance, TA précédent) dans #2866, chacune avec la migration qui les supprime. Cette PR s'empile sur #2866, et `chantier_territoire` ne lit déjà plus `compute_ta_ch` quand elle arrive. Son contenu ne change pas.

## Intention

Dernière PR du chantier côté pilote-2. Depuis la PR 13 (#2878), plus aucune colonne exposée à l'appli ne dépend du taux mandat. Seules les quatre colonnes `possede_*` de `chantier_identite` le lisaient encore, et sa migration les supprime. La chaîne de calcul du mandat (VACG, VCG, TAG, TA proposé global) devient donc entièrement morte. On la retire du dbt et on supprime en base les relations qu'elle laisse.

## Objectifs

### `chantier_identite`

- Retirer les CTE `ch_maille_has_ta_pivot_clean`, `synthese_triee_par_date` et `ch_has_meteo`, leurs deux jointures, et les colonnes `possede_taux_avancement_departemental`, `_regional`, `possede_meteo_departemental` et `_regional`. Le modèle ne lit plus `compute_ta_ch`.
- `models/exposition/chantier/schema.yml` : retirer les quatre colonnes.

### Modèles supprimés (9)

| Modèle | Matérialisation | Lu par (avant) |
|---|---|---|
| `compute_ta_ch` | table | `chantier_identite` |
| `get_max_date_vaca_ch` | vue | `compute_ta_ch` |
| `get_vcg` | vue | `merge_computed_values`, `compute_ta_indic_jalon`, `merge_computed_values_jalon` |
| `compute_vacg` | vue | `merge_computed_values`, `get_last_vacg_jalon_nofill` |
| `compute_vacp` | vue | `merge_computed_values` |
| `get_last_vacg_jalon_nofill` | vue | `get_last_vacg_jalon`, `get_last_vacg_tous_jalons` |
| `get_last_vacg_tous_jalons` | vue | `get_last_vacg_jalon` |
| `get_last_vacg_jalon` | table | `compute_ta_indic_jalon`, `merge_computed_values_jalon` |
| `merge_computed_values_jalon` | table | personne |

Avec eux : la variable `vcg_max_date` de `dbt_project.yml` (lue seulement par `get_vcg`), le test unitaire `test_compute_vacg` et leurs entrées dans `models/df3/schema.yml`.

### Colonnes retirées des modèles gardés

| Modèle | Colonnes retirées | Pourquoi le modèle reste |
|---|---|---|
| `merge_computed_values` (table) | `vacg`, `vacp`, `date_valeur_proposition`, `vcg`, `vcg_date` | source de `compute_ta_indic` ; importé par copilot |
| `compute_ta_indic` (vue) | `unbounded_tag`, `unbounded_tap_global`, `unbounded_tap_courant`, `unbounded_tap_adate`, `tag`, `tap_global`, `tap_courant`, `tap_adate`, et les cinq colonnes héritées ci-dessus | lu par `indicateur_territoire` (`evolution_avancement`), `compute_tendance_ch_jalon` et `get_last_vaca` ; importé par copilot |
| `get_last_vaca` (vue) | toutes sauf `indic_id`, `zone_id`, `date_valeur_actuelle` | lu par `get_date_pro_maj_indic` (`est_a_jour`, `prochaine_date_maj`) |
| `compute_ta_indic_jalon` (table) | `vacg`, `date_vacg`, `vcg`, `vcg_date`, `unbounded_tag`, `unbounded_tag_proposition`, `tag`, `tag_proposition` | taux par jalon. `vacp` et `date_valeur_proposition` restent : ils font le TA proposé du jalon (`taa_proposition`) |
| `compute_ta_ch_jalon` (table) | `vcg_agg` (et `vcg` dans ses CTE) | taux chantier par jalon. `vcg_agg` n'était lu par personne (trouvé pendant le cadrage, absent de #2871) |

Les colonnes qui ne relèvent pas du mandat restent, même mortes côté dbt (`vca_courant_date`, `vca_adate_date`, `taa_courant` : copilot les lit).

### Script `DROP` à usage unique

Script `apps/pilote-ppg/scripts/migration/20261208-supprime-chaine-mandat-dbt.sql`, lancé par `run_migration.sh` après le déploiement du datajob. Il supprime les 9 relations dans une transaction, avec `IF EXISTS` et sans `CASCADE` (un dépendant inattendu doit faire échouer le script, pas disparaître en silence) : d'abord les vues, des dépendantes vers leurs parents, puis les tables.

Ce n'est pas une migration Prisma (décision du 2026-12-08) : `df3` n'est même pas dans les `schemas` du datasource. Et une migration part avec l'appli, avant le datajob : chaque run horaire de l'ancien datajob recréait alors ce qu'elle avait supprimé.

- Les 6 vues partiraient seules : au premier run horaire, dbt reconstruit leurs parents (`agg_all_replicate`, `merge_computed_values`, `int_propositions_valeurs`) et l'ancienne relation est supprimée avec `DROP … CASCADE`, ce qui les emporte. Le script sert de filet.
- Les 3 tables (`compute_ta_ch`, `get_last_vacg_jalon`, `merge_computed_values_jalon`, 34 Mo sur la démo) n'ont pas de parent dans `pg_depend` : sans le script, elles resteraient figées.
- Rien hors de `df3` n'en dépend (`pg_depend` lu sur `pilote_demo`, copie de prod du 2026-11-20). Les types (vue ou table) y correspondent à la configuration dbt.

### Documentation

- `models/df3/schema.yml` : retirer les modèles supprimés et la colonne `tag`. Corriger les descriptions qui renvoyaient à `possede_taux_avancement_*` et à copilot.
- `README.md` du dbt : retirer le taux d'avancement global (étapes 3, 6 et 7 de la data factory).
- `models/df3/4_compute/unit_tests.yml` déclare deux fois `version` et `unit_tests`. Le second bloc écrase le premier, si bien que `test_get_date_pro_maj_indic_par_zone`, le seul test sur la lecture de `get_last_vaca`, ne tourne pas. Mon choix : fusionner les deux blocs dans cette PR, puisque `get_last_vaca` change. Si ce test, une fois rétabli, échoue pour une raison étrangère à la PR, je le signale au lieu de le corriger.

## Non-objectifs

- Les autres relations orphelines de `df3` vues sur la démo, sans lien avec le mandat et absentes du dépôt : `get_date_bascule_depassee` (vue) et `mesure_last_null_erase_keep_lastvalmonth` (table, 42 Mo). Elles seront signalées dans la PR, pas supprimées.
- Les colonnes de staging du paramétrage VACG (`param_vacg_*`, `partitionne_vacg_par`, `vacg_operation`) : copilot importe ces tables, et le paramétrage est hors chantier.
- copilot : rien n'y est modifié. Son adaptation lui est décrite dans la PR.

## Anti-objectifs

- Changer une valeur, ou un nombre de lignes, d'une colonne gardée. Seule exception admise : les lignes que l'ancienne jointure sur `compute_vacp` dupliquait (voir « Déploiement »).
- Casser l'import de copilot, ou vider ses colonnes en production sans qu'il ait été adapté.
- Écrire dans `pilote_demo`.

## Approches

| Sujet | Options | Décision de Triko (2026-12-07) |
|---|---|---|
| copilot (`vacg` et `tag` lus dans `valeurs_front` et `en_vigueur`) | A. Tout retirer, et la mise en prod du datajob attend copilot. B. Tout retirer, sans attendre. C. Garder `vacg`, `vcg` et `tag` pour copilot, et finir dans une PR suivante. | **A.** Le merge sur `dev` peut se faire avant : copilot ne lit que la base de production. |
| `DROP` des relations orphelines | A. Migration dans cette PR. B. Migration dans une PR suivante, après le déploiement du datajob (comme la PR 11 après la PR 10). | **A**, remplacée le 2026-12-08 par **un script à usage unique dans cette PR**, lancé après le datajob : ce ne sont pas des objets Prisma. |

## copilot

Lu sur `origin/main` (23229c0, 2026-12-04). Le seul commit plus récent (ef52700, 2026-12-07) ne touche ni à l'import Pilote ni aux modèles cités ici.

- copilot importe 6 relations `df3` : `agg_all`, `agg_all_replicate`, `compute_ta_indic`, `compute_vaca`, `get_date_pro_maj_indic` et `merge_computed_values`. Aucune des 9 relations supprimées n'en fait partie.
- Une colonne qui disparaît de la source ne casse pas l'import dlt : elle reste dans la base copilot, remplie de NULL (établi à la PR 11). Piège : un import `--force` recrée la table sans la colonne, et `stg__pilote_compute_ta_indic`, qui sélectionne les colonnes par leur nom, casse alors.
- Ce qui deviendrait vide sans adaptation :
  - `cp_marts/valeurs_front.sql` : `vacg` (mart « transmis au front ») ;
  - `analytics/en_vigueur.sql` : `vacg` (de `merge_computed_values`) et `tag` (de `compute_ta_indic`).
- Ce que copilot doit faire avant la mise en prod du datajob :
  - ne plus lire `vacg` ni `tag` dans ces deux modèles (les retirer, ou les remplacer par un équivalent par jalon) ;
  - retirer `vacg`, `vacp`, `date_valeur_proposition`, `vcg`, `vcg_date`, `unbounded_tag`, `unbounded_tap_*`, `tag` et `tap_*` de `stg__pilote_compute_ta_indic`, de la source `pilote_df3` (`merge_computed_values`, `compute_ta_indic`) et de leur documentation.

## Déploiement

Dans chaque environnement (`dev-datajobs`, `preprod-datajobs`, `prod-datajobs-ditp`) :

1. La migration `20261207120000` (#2878) passe avec l'appli (`prisma migrate deploy`, fin du build). Cette PR n'ajoute pas de migration.
2. Le datajob est déployé ensuite, loin de :00 (run horaire). Avant la migration de #2878, son `MERGE` sur `chantier_identite` échouerait : la table aurait encore les colonnes `possede_*` que dbt ne produit plus.
3. Avant le script, vérifier en lecture seule le type des 9 relations et l'absence de dépendant hors `df3` (requête dans la PR) : un écart ferait échouer le script, sans rien supprimer.
4. Après le déploiement du datajob, lancer le script, loin de :00 : un `DROP` qui tombe pendant un run horaire attend ses verrous, ou fait échouer ce run (rattrapé au suivant). En local : `bash scripts/migration/run_migration.sh scripts/migration/20261208-supprime-chaine-mandat-dbt.sql`. Sur Scalingo : la même commande dans `scalingo --app … run "…"`. Contrôler ensuite que les 9 relations n'existent plus (`to_regclass`).

En production, en plus :

- le datajob ne part qu'après l'adaptation de copilot (voir plus haut), donc le script aussi ;
- avant de déployer le datajob, chercher en lecture seule les propositions en cours en double pour un même indicateur et un même territoire (requête dans la PR). L'ancienne jointure de `merge_computed_values` sur `compute_vacp` ne portait pas sur la date : chaque doublon multipliait les lignes du couple, jusqu'à `compute_ta_indic` et copilot. Il n'y en a aucun sur la copie de prod du 2026-11-20 (303 propositions en cours). S'il y en a en prod, le nombre de lignes baissera au déploiement : c'est une correction, à signaler à l'équipe copilot.

## Vérification

1. **Aucun résultat ne change**, en lecture seule sur `pilote_demo` (`default_transaction_read_only`). Pour chacun des 6 modèles modifiés (`merge_computed_values`, `compute_ta_indic`, `get_last_vaca`, `compute_ta_indic_jalon`, `compute_ta_ch_jalon`, `chantier_identite`), on compile l'ancien et le nouveau SQL, et on les exécute sur les mêmes relations amont. On compare :
   - le nombre de lignes (une jointure retirée qui dupliquait des lignes se verrait ici) ;
   - `EXCEPT ALL` dans les deux sens, sur toutes les colonnes gardées.

   Chaque modèle donne le même résultat à entrées égales. Par récurrence, toute la chaîne donne donc le même résultat.
2. **Le projet tourne de bout en bout** sur une base jetable, copie de `pilote_demo` dans `postgres-pilote-demo` (écriture, à faire valider par Triko, base supprimée à la fin) :
   - appliquer la migration de #2878 et le script (la migration de cette PR, jusqu'au 2026-12-08, avec les mêmes `DROP`) ;
   - lancer `dbt run` comme le datajob horaire (staging, intermediate, puis exposition et df3) avec le nouveau code. Cela prouve qu'aucun modèle gardé ne lit une colonne retirée, et que le `MERGE` sur `chantier_identite` passe ;
   - vérifier que les 9 relations n'existent plus ;
   - lancer les tests unitaires dbt (`dbt test --select test_type:unit`).
3. **Projet dbt** : `dbt parse` et `sqlfluff lint models/`, comme la CI.
4. **Appli** (une migration était ajoutée jusqu'au 2026-12-08 ; depuis, seul un script SQL hors build) : `pnpm lint`, `pnpm test:client` et `pnpm test:server` dans `apps/pilote-ppg`, ce dernier sur une copie jetable de la base de test migrée (écriture dans `postgres-pilote-test`, même validation). Demander à Triko s'il veut les e2e. Pas de `pnpm eval`.
