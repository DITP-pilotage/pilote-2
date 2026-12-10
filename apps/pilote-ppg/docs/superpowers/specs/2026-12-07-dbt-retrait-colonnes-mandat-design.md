# PR 12 : le dbt ne produit plus les colonnes mandat

Date : 2026-12-07
Plan d'ensemble : `docs/superpowers/plans/2026-12-02-suppression-mandat-plan-pr.md` (non versionné), section « PR 12 ».
Base : PR 14 (#2866, branche `claude/tendance-sans-mandat-b62765`, commit 55b407734).

> **Révision du 2026-12-08 : PR découpée, #2871 fermée.** Décision de Triko : ce qui porte sur les colonnes de la PR 11 (les 9 colonnes, la CTE `mediane_par_chantier`, les jointures `get_vcg` et `get_last_vaca`, la clé JSON, la doc, la fixture et le seed) rejoint #2864 (décision 11 de sa spec), qui retire ainsi ses colonnes en base et dans le dbt d'un seul coup. Ce qui porte sur celles de la PR 14 (`tendance`, `tendance_int_index`, le TA précédent, les CTE `ta_ch_today` et `ta_ch_prev_month`) part dans la PR 14 (#2866), avec la migration qui les supprime. Ce document garde l'analyse : les lecteurs du JSON, et l'inventaire pour la PR de nettoyage.

## Intention

Les migrations des PR 11 (#2864) et 14 (#2866) ont supprimé les colonnes mandat de `chantier_territoire` et `indicateur_territoire`. Le dbt les produit encore, et le `MERGE` les ignore. Cette PR les retire des deux modèles d'exposition, avec ce qui ne servait qu'à elles, pour que le projet dbt corresponde de nouveau au schéma. Aucun résultat ne change, hors colonnes retirées.

## Objectifs

- `models/exposition/chantier/chantier_territoire.sql` :
  - retirer les colonnes `taux_avancement_mandat`, `date_taux_avancement_mandat`, `ecart` (PR 11), `tendance`, `tendance_int_index`, `taux_avancement_mandat_valeur_precedente` et `date_taux_avancement_mandat_valeur_precedente` (PR 14) ;
  - retirer les CTE `mediane_par_chantier`, `ta_ch_today` et `ta_ch_prev_month`, et leurs trois jointures. Le modèle ne lit plus `compute_ta_ch`.
- `models/exposition/indicateur/indicateur_territoire.sql` :
  - retirer `valeur_cible_mandat`, `date_valeur_cible_mandat`, `taux_avancement_mandat`, `taux_avancement_mandat_proposition`, `valeur_actuelle_mandat` et `date_valeur_actuelle_mandat`. On garde `valeur_initiale`, `date_valeur_initiale` et `territoire_nom` ;
  - retirer les jointures `get_vcg` et `get_last_vaca`, qui n'alimentaient que ces colonnes. `get_last_vaca` reste un modèle : `get_date_pro_maj_indic` le lit pour `est_a_jour` et `prochaine_date_maj` ;
  - retirer la clé `taux_avancement_mandat` du JSON `evolution_avancement`. Les clés `date`, `valeur` et `taux_avancement_jalon` restent.
- `models/df3/schema.yml` : corriger les descriptions devenues fausses. `tag_ch` n'est plus « remonté comme TA du chantier », et le TA précédent de `compute_ta_ch` n'est plus exposé. Dire que `compute_ta_ch`, `get_max_date_vaca_ch`, `compute_ta_indic.tag` et `get_vcg` n'alimentent plus, côté appli, que `chantier_identite.possede_taux_avancement_*`, jusqu'à la PR 13, et que copilot lit encore `tag`, `vcg` et `vacg` (voir « Pour la PR de nettoyage »).
- Appli (`apps/pilote-ppg`), la clé JSON disparue :
  - `GetEvolutionIndicateurTerritoireQuery.integration.test.ts` : retirer `taux_avancement_mandat` et son commentaire de la fixture. Le test garde son objet (tri, et taux du jalon quand il existe) ;
  - `tests/seed/public/indicateur_territoire.csv` : retirer la clé des 45 lignes qui la portent.

## Ce que lit l'appli

Les lecteurs de `evolution_avancement` ne lisent que `date`, `valeur` et `taux_avancement_jalon` :
- `GetEvolutionIndicateurTerritoireQuery` (destructure les trois clés) ;
- `RecupererEvolutionTauxAvancementTerritoiresQuery` et `RecupererEvolutionValeursAvancementTerritoiresQuery` ;
- l'export historique (`PrismaIndicateurRepository`, `valeur` et `date`) ;
- `historiquesValeurs`, transmis tel quel au client par `PrismaIndicateurRepository` (deux endroits), `IndicateurSQLRepository` et `DetailsIndicateursTerritoireContrat`. Le client (`useIndicateurEvolution`) ne lit que `date` et `valeur`.

La clé disparue ne change donc rien à l'écran ni aux exports. Elle allège seulement la charge utile envoyée au client. Les types (`HistoriqueValeur`, `historique_valeurs`) ne la déclarent plus depuis la PR 8.

## Non-objectifs

- **La chaîne de calcul du mandat reste** (décision de Triko du 2026-12-07, approche A ci-dessous) : `get_vcg`, `compute_vacg`, `compute_vacp`, `merge_computed_values` (`vacg`, `vcg`, `vacp`), `compute_ta_indic` (`tag`, `tap_*`), `compute_ta_ch`, `get_max_date_vaca_ch`, et les colonnes de `get_last_vaca`. Ce qui la retient, et ce qui est déjà mort, est noté plus bas pour la PR de nettoyage.
- `README.md` : inchangé. Il décrit le calcul du taux global, qui existe toujours.
- La PR 13 (`possede_taux_avancement_*` sur le jalon).
- copilot : cette PR ne change rien de ce qu'il lit (voir Déploiement).

## Anti-objectifs

- Changer une valeur, ou le nombre de lignes, d'une colonne gardée.
- Écrire dans une base : la vérification se fait en lecture seule.

## Approches

| Approche | Décision |
|---|---|
| **A. PR stricte** : les deux modèles d'exposition, le JSON, la doc, la fixture et le seed | **Retenue.** La preuve « rien ne change » reste simple. Toute la chaîne de calcul part d'un coup après la PR 13, comme la spec de la PR 14 le prévoyait déjà, et copilot n'est prévenu qu'une fois pour `df3`. |
| B. A, plus le code mort qui ne dépend pas de la PR 13 | Écartée. Le nettoyage se ferait en deux fois, avec plus de modèles à comparer, et `vacp` et `tap_*` passeraient à NULL chez copilot. |
| C. Intégrer la PR 13 et tout retirer | Écartée. La PR 13 change ce qui s'affiche et son jalon reste à choisir : on ne pourrait plus dire qu'aucun résultat ne change. |

## Pour la PR de nettoyage, après la PR 13

Inventaire du 2026-12-07 (dbt, appli, copilot `origin/main` 23229c0) :

- **Retenu par `chantier_identite`** (`has_ta_dept`, `has_ta_reg`, `has_ta_nat` à partir de `compute_ta_ch.tag_ch`, toutes valeurs de `valid_on` confondues) : `compute_ta_ch`, `get_max_date_vaca_ch`, `compute_ta_indic.tag`, `merge_computed_values.vacg` et `vcg`, `compute_vacg`, `get_vcg`.
- **Déjà mort** :
  - `compute_vacp`, `merge_computed_values.vacp` et `date_valeur_proposition`, `compute_ta_indic.tap_*` (le TA proposé des jalons vient de `int_propositions_valeurs`, dans `compute_ta_indic_jalon`) ;
  - côté jalons : `get_last_vacg_jalon`, `get_last_vacg_tous_jalons`, `get_last_vacg_jalon_nofill`, et `vacg`, `vcg`, `tag`, `tag_proposition` de `compute_ta_indic_jalon` ;
  - `merge_computed_values_jalon`, que rien ne lit ;
  - les colonnes de `get_last_vaca` autres que `date_valeur_actuelle` (seul `get_date_pro_maj_indic` le lit encore).
- **copilot** importe `df3.compute_ta_indic` et `df3.merge_computed_values`. Il lit `vacg` et `tag` (`cp_marts/valeurs_front.sql`, `analytics/en_vigueur.sql`), et son staging `stg__pilote_compute_ta_indic` sélectionne aussi `vacp`, `vcg`, `unbounded_tag`, `unbounded_tap_*` et `tap_*` par leur nom.
- Le test unitaire `compute_vacg` de `models/df3/4_compute/unit_tests.yml` partira avec son modèle.

## Vérification

1. **Aucun résultat ne change** : compiler l'ancienne et la nouvelle version des deux modèles (`dbt compile`, cible duckdb `local`, profil et cible de compilation dans le scratchpad), puis exécuter les deux `SELECT` en lecture seule sur `pilote_demo` (`default_transaction_read_only`), qui contient toutes les relations amont. Comparer :
   - le nombre de lignes. Une jointure retirée qui dupliquait des lignes se verrait ici ;
   - `EXCEPT ALL` dans les deux sens, sur toutes les colonnes gardées ;
   - pour `evolution_avancement`, l'ancien JSON privé de la clé `taux_avancement_mandat`, élément par élément et dans l'ordre, contre le nouveau.
2. **Projet dbt** : `dbt parse` et `sqlfluff lint models/`, comme la CI. Aucun test unitaire dbt ne porte sur les deux modèles touchés.
3. **Appli** : `pnpm lint`, `pnpm test:server` et `pnpm test:client` dans `apps/pilote-ppg`. Le seed e2e change : demander à Triko s'il veut les e2e.

## Déploiement (pour la description de PR)

- **À déployer seulement après les PR 11 et 14 en production.** dbt écrit par `MERGE` sur les colonnes de la table cible (`on_schema_change` non configuré). Si dbt cessait de produire une colonne que la table a encore, le run horaire échouerait à chaque heure, et tout le territorial en aval avec lui. Dans l'autre sens, une colonne produite que la table n'a plus est ignorée : c'est l'état actuel, entre les PR 11 et 14 et celle-ci.
- La condition vaut pour chaque environnement (`dev-datajobs`, `preprod-datajobs`, `prod-datajobs-ditp`) : les migrations `20261203120000` et `20261203140000` doivent être appliquées sur sa base avant le premier run du datajob avec ce code. Si les PR 11, 14 et 12 partent ensemble : l'appli d'abord (les migrations passent à la fin de son build), puis le datajob, loin de :00 (run horaire). En cas d'erreur, le run suivant se rétablit seul une fois les migrations appliquées.
- **copilot** : cette PR ne supprime aucune colonne en base. Elle retire seulement la clé `taux_avancement_mandat` du JSON `indicateur_territoire.evolution_avancement`, que copilot recopie (`stg__pilote_indicateur_territoire`, `int__indicateur_territoire`, `int__indicateur_territoire_jalon`) sans en lire les clés. Les colonnes mandat que copilot lit encore (`stg__pilote_chantier_territoire`, `stg__pilote_indicateur_territoire`, puis `int__*`, `chantier_territoire_ta_par_jalon`, `marts__completude_quali_*`, `marts__ta_synthese`, `int_categorisation_ta`) disparaissent avec les migrations des PR 11 et 14 : leur adaptation est laissée à l'équipe copilot.
