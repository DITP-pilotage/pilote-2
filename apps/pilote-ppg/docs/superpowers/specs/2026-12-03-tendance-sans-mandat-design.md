# PR 14 : une tendance par jalon, affichée sur le jalon par défaut

Date : 2026-12-03
Plan d'ensemble : `docs/superpowers/plans/2026-12-02-suppression-mandat-plan-pr.md` (non versionné), section « PR 14 ».
Base : PR 11 (#2864, branche `claude/migration-suppression-mandat-60870c`, commit 34b1ed17d).
Maquettes : canevas « Tendance du chantier : dernière évolution datée » (https://claude.ai/artifact/PEJpoyvWmKrqFpcyzN1JdP).

## Intention

La colonne « Évolution temporelle » de la page chantier est incompréhensible. Exemple : CH-061 en Bourgogne-Franche-Comté, avec le jalon 2024 affiché.
- Le taux 2024 vaut 43 %.
- La tendance annonce « en hausse par rapport au taux précédemment mesuré (45 %, 12/2025) ».
- Ce 45 % est le taux mandat de 12/2025. Le taux actuel auquel on le compare (51 %, 07/2026) n'est affiché nulle part.
- L'année du jalon sélectionné est affichée sous le titre, alors que la tendance n'en dépend pas.

On veut une tendance qui décrit **la dernière évolution du chantier**, toujours la même quel que soit le jalon sélectionné. Elle ne doit plus dépendre du mandat, et l'utilisateur doit voir ce qui est comparé : deux taux datés.

## Calcul actuel

dbt, `chantier_territoire.sql` :
- `get_max_date_vaca_ch` donne, pour chaque chantier × zone, les deux dates de VA les plus récentes, tous indicateurs confondus, y compris ceux de poids nul.
- `compute_ta_ch` calcule à ces deux dates le taux mandat (`tag_ch`), sur la cible globale (VCG).
- `tendance` compare les deux taux arrondis. Sans taux précédent, elle vaut `STAGNATION`.
- `taux_avancement_mandat_valeur_precedente` et sa date exposent le point précédent.

## Objectifs

1. **Calcul (approche A, choisie par Triko le 2026-12-03)** : comparer le taux du chantier à ses deux dernières dates de mise à jour, sur la cible d'un jalon et non plus sur la cible globale.
2. **Un calcul par jalon (décision de Triko du 2026-12-03)** : pour chaque ligne de `chantier_territoire_jalon`, dbt calcule le taux précédent, sa date et la tendance. Le point actuel est le `taux_avancement` du jalon, déjà exposé, avec sa date.
3. **L'app affiche la tendance du jalon par défaut** (celui de la date de bascule, `jalonParDefaut`), quel que soit le jalon sélectionné. La règle vaut partout : page chantier, rapport détaillé, accueil, alertes et leurs filtres, exports, Albert.
4. **Affichage daté**, comme sur le canevas (section Affichage).
5. **Sans taux précédent**, la tendance n'est plus « Stable » : elle vaut `NULL`, et l'écran l'affiche comme une tendance non calculable (décision de Triko du 2026-12-03).

## Non-objectifs

- La période de comparaison reste la même : les deux dernières dates de mise à jour. Selon les chantiers, ces dates sont séparées de quelques jours à 28 mois, et les dates affichées le rendent visible. La fenêtre fixe (approche B) est écartée.
- Pas de courbe ni de série historique (approche C, gardée pour plus tard).
- Les tendances des autres jalons sont calculées, mais ne sont affichées nulle part.
- La règle de l'alerte « tendance en baisse » ne change pas (`tendance = 'BAISSE'`). Seule la ligne lue change : celle du jalon par défaut.
- La chaîne de calcul du mandat dans dbt (`get_vcg`, `compute_vacg`, `compute_vacp`, `compute_ta_indic.tag`, `compute_ta_ch.tag_ch`) reste en place : `chantier_identite` (PR 13) et `ecart` / `mediane_par_chantier` (PR 12) la lisent encore. Elle sera retirée par une PR de nettoyage après les PR 12, 13 et 14.
- Pas de nouveau champ dans les sorties d'Albert. Seules ses descriptions changent.
- Pas d'evals pendant le dev (consigne de Triko).

## Anti-objectifs

- Un écran qui laisse croire que le taux précédent se compare au taux du jalon sélectionné.
- Un taux actuel de la tendance différent du taux du jalon par défaut affiché ailleurs. La jauge, la colonne « Avancement » de l'accueil et la tendance doivent concorder.
- Un badge « En hausse » à côté de deux taux affichés identiques : le badge compare les taux arrondis, ceux que l'écran affiche.

## Approches

| Approche | Ce que c'est | Décision |
|---|---|---|
| **A. Deux dernières dates, cible d'un jalon** | Même mécanique qu'aujourd'hui, seule la cible change | **Retenue.** C'est la plus fidèle à « la dernière évolution », et les valeurs bougent peu (voir Mesures). |
| B. Fenêtre fixe de 12 mois | Taux d'aujourd'hui contre taux d'il y a 12 mois | Écartée : elle noie une évolution récente. |
| C. Série affichée en courbe | Série mensuelle du taux, mini-courbe | Écartée pour l'instant : il faudrait une table de série dans dbt. |

Pour choisir le jalon de la cible, quatre variantes ont été comparées :

| Variante | Décision |
|---|---|
| Année civile, calculée par dbt | Écartée : la tendance serait vide en janvier 2027, puisqu'il n'existe que 238 VC 2027 (couples indicateur × zone) contre 24 109 pour 2026. |
| Jalon de bascule, calculé par dbt | Écartée : dbt ne connaît pas la date de bascule. |
| Jalon le plus récent calculable, calculé par dbt (première version de la spec) | Écartée par Triko. Entre le 1er janvier et la bascule, la tendance aurait compté des VA de N+1 sous un libellé « 2026 », alors que la jauge 2026 ne les compte pas. Elle s'écartait aussi du jalon par défaut, que les alertes utilisent déjà. |
| **Une tendance par jalon dans dbt, le jalon par défaut choisi par l'app** | **Retenue.** dbt n'a pas besoin de la date de bascule. La tendance concorde avec la jauge, la colonne « Avancement » et les alertes (`Chantier.filterByAlertes` travaille déjà sur `jalonParDefaut`). Elle ajoute aussi moins de colonnes. |

Ce que coûte la variante retenue :
- la tendance est vide quand le taux du jalon par défaut n'est pas calculable, comme le taux lui-même. Cela fait 563 couples aujourd'hui, et ce sera la plupart des chantiers après la bascule si les VC de la nouvelle année manquent ;
- entre le 1er janvier et la bascule, la tendance ignore les VA de la nouvelle année, comme le reste de l'écran ;
- tous les lecteurs de `chantier_territoire.tendance` passent à la ligne du jalon par défaut.

## Mesures (base démo, copie de la prod du 2026-11-20, jalon par défaut 2026)

Prototype SQL en lecture seule (annexe), qui suit exactement le calcul décrit plus bas :
- **CH-061, REG-27** : 45 % (2025-12-01) → 51 % (2026-07-01), en hausse. La capture est reproduite.
- **Cohérence** : pour les 6 910 couples qui ont un taux 2026, la date du point actuel est égale à `date_taux_avancement` du jalon 2026.
- **7 473 couples chantier × territoire applicables ont une tendance aujourd'hui** :
  - 6 186 gardent la même ;
  - 362 « Stable » deviennent « en hausse » (241) ou « en baisse » (121). C'est l'effet du classement des dates sur les seuls indicateurs de poids non nul (étape 2) : ces couples comparaient deux fois les mêmes valeurs ;
  - 5 deviennent « Stable » ;
  - 357 « Stable » n'ont plus de taux précédent et deviennent « Non calculable » ;
  - 563 deviennent vides, faute de taux 2026 calculable.

## Calcul dans dbt

Nouveau modèle, par exemple `models/df3/4_compute/compute_tendance_ch_jalon.sql` (le nom est laissé au builder). Il produit une ligne par chantier × zone × jalon de `compute_ta_ch_jalon` :

1. **Point actuel** : `taa_courant_ch` et `date_ta` de `compute_ta_ch_jalon`, c'est-à-dire le `taux_avancement` et la `date_taux_avancement` exposés. On ne les recalcule pas. Si le taux est nul, la tendance l'est aussi.
2. **Date précédente** : la date de VA la plus récente strictement antérieure à la date actuelle. On la cherche parmi les seuls indicateurs de poids strictement positif (`int_ponderation_reelle.poids_zone_reel > 0`).
   - Ne pas réutiliser `get_max_date_vaca_ch` : il classe aussi les dates des indicateurs de poids nul, que le taux ignore. On comparerait alors deux fois les mêmes valeurs (362 couples sur la base démo).
   - Pour un jalon passé, les deux dates sont donc dans ce jalon ou avant.
3. **Taux précédent** : c'est le taux du jalon recalculé à la date précédente.
   - Pour chaque indicateur de poids > 0, on prend sa dernière VA (`compute_ta_indic.vaca`) dont la date est antérieure ou égale à la date précédente.
   - VI : `vig`. Cible : `get_vca_jalon.vca` du même jalon.
   - On applique la macro `compute_ta` avec le sens de l'indicateur (`metadata_parametrage_indicateurs.tendance`), puis on borne à [0, 100].
   - Agrégation identique à `compute_ta_ch_jalon` :
     - somme pondérée par `poids_zone_reel` ;
     - `NULL` si un taux d'indicateur est nul, ou si le nombre d'indicateurs diffère de `get_n_indic_in_ta_expected` ;
     - bornée à [0, 100], arrondie à 3 décimales ;
     - date : la VA la plus récente des indicateurs retenus.
4. **Tendance** :
   - taux actuel nul → `NULL` ;
   - taux précédent nul → `NULL` ;
   - sinon, on compare `ROUND(actuel)` et `ROUND(precedent)` comme aujourd'hui : `HAUSSE`, `BAISSE` ou `STAGNATION`.

   On garde la comparaison des arrondis : l'écran affiche des taux entiers, donc le badge et les deux taux affichés concordent toujours. L'infobulle actuelle annonce à tort un seuil de 1 point : on la corrige.
5. `chantier_territoire_jalon.sql` expose les trois nouvelles colonnes.

## Colonnes

`chantier_territoire_jalon`, ajoutées (noms laissés au builder) :
- `taux_avancement_precedent` (FLOAT) et `date_taux_avancement_precedent` (DATE) ;
- `tendance` (`type_tendance`, l'énumération existante).

`chantier_territoire`, supprimées : `tendance`, `tendance_int_index`, `taux_avancement_mandat_valeur_precedente`, `date_taux_avancement_mandat_valeur_precedente`. Aucun modèle dbt ne les lit.

## Une seule PR, et son déploiement

Tout passe dans **une seule PR 14** (décision de Triko du 2026-12-03), empilée sur #2864 : le modèle dbt, la migration, `schema.prisma`, les lecteurs et l'affichage.

dbt écrit par `MERGE` sur les colonnes de la table cible (`incremental_strategy='merge'`, sans `on_schema_change`) :
- si la table a une colonne que le modèle ne produit pas, le run échoue ;
- si le modèle produit une colonne que la table n'a pas, elle est ignorée.

D'où, dans cette PR :
- `chantier_territoire_jalon.sql` produit les trois nouvelles colonnes, et la migration les ajoute à la table ;
- la migration supprime les quatre colonnes de `chantier_territoire`, et `chantier_territoire.sql` ne les produit plus, avec les CTE `ta_ch_today` et `ta_ch_prev_month` (révision du 2026-12-08, ci-dessous).

Risque accepté au déploiement : l'app applique la migration à la fin de son build, et le projet dbt est redéployé de son côté. Entre les deux, chaque run échoue, quel que soit l'ordre : l'ancien modèle ne produit pas les trois colonnes de `chantier_territoire_jalon`, et le nouveau ne produit plus les quatre colonnes que `chantier_territoire` a encore avant la migration. On déploie donc l'appli puis le datajob dans la même heure, loin de :00. Si un run tombe entre les deux, le suivant passe.

Entre la migration et le premier run dbt réussi, les trois colonnes sont vides : toutes les tendances s'affichent « Non calculable », une heure au plus. Pour l'éviter, on peut lancer le run dbt à la main juste après le déploiement.

### Révision du 2026-12-08 : le dbt suit la migration dans la même PR

Décision de Triko : la PR qui supprime une colonne en base la retire aussi du dbt. `chantier_territoire.sql` ne produit donc plus `tendance`, `tendance_int_index`, `taux_avancement_mandat_valeur_precedente` ni sa date, et perd les CTE `ta_ch_today` et `ta_ch_prev_month` avec leurs jointures. Il ne lit plus `compute_ta_ch`, que seul `chantier_identite` lit encore (jusqu'à #2882). Les descriptions de `models/df3/schema.yml` le disent. Ce retrait était prévu dans la PR 12 (#2871), découpée puis fermée, puis dans #2882.

- Aucune autre colonne ne change : l'ancien et le nouveau `chantier_territoire`, compilés puis exécutés en lecture seule sur `pilote_demo`, donnent 20 280 lignes de chaque côté et un `EXCEPT ALL` vide dans les deux sens, sur les colonnes gardées.
- Ordre de déploiement : avant, le datajob pouvait partir le premier. Il ne le peut plus, puisque le nouveau modèle ne produit plus des colonnes que la table a encore avant la migration. C'est le même ordre que la PR 11 : l'appli (migration), puis le datajob, dans la même heure.

### Révision du 2026-12-14 : l'affichage passe dans une PR à part

Décision de Triko : cette PR garde le calcul de la tendance et du taux précédent par jalon, et reprend l'affichage d'avant. La nouvelle présentation (section « Affichage » ci-dessous) part dans une PR en haut de la pile, au-dessus de #2882.

Dans cette PR, l'affichage est donc celui de dev, branché sur la tendance du jalon par défaut :
- accueil, rapport détaillé et tuiles : colonne « Tendance », `BadgeTendance` et infobulles de dev ;
- page chantier et rapport détaillé : bloc « Evolution temporelle » de dev, qui lit `derniereEvolution` (tendance, taux précédent et sa date) au lieu des colonnes du mandat ;
- écarts avec dev :
  - l'année affichée sous « Evolution temporelle » est celle du jalon par défaut (`derniereEvolution.jalon`), et non le jalon sélectionné ni « 2026 » en dur, pour rester celle de la tendance affichée ;
  - tendance non calculable (décision de Triko du 2026-12-14) : dans les tableaux, le tiret simple « - » gris, lu « Non calculable » (`CelluleTendance`) ; dans les blocs « Evolution temporelle », « Non calculable » à la place du badge, la phrase de dev restant dessous. Sur dev, rien ne s'affichait.

## Affichage

Dessiné sur le canevas. Les dates suivent le format actuel (MM/YYYY, avec `PiloteDateFormatter` dans le widget).

### Page chantier (`ColonneSituation.tsx`) et rapport détaillé (`AvancementChantier.tsx`)

- **Titre** : « Dernière évolution », à la place de « Evolution temporelle ». Il n'a ni année ni infobulle.
- **Badge** :
  - « En hausse » ou « En baisse », avec l'icône et la couleur actuelles, sans le nombre de points (décision de Triko : les deux taux affichés le donnent déjà) ;
  - « Stable » quand l'écart arrondi vaut 0 ;
  - pour un chantier archivé, la variante grise est gardée.
- **Valeurs** : « 45% en 12/2025 → 51% en 07/2026 ». Le taux précédent est en gris, le taux actuel en bleu France. Il n'y a pas de libellé au-dessus.
- **Pas de note sous la tendance** (décision de Triko du 2026-12-14) : le bloc n'explique pas le calcul. L'infobulle de la section le fait, y compris pourquoi les valeurs diffèrent de la jauge quand un autre jalon est sélectionné.
- **Tendance non calculable** (`tendance` nulle : pas de taux précédent, ou taux du jalon par défaut non calculable) : ni badge, ni valeurs. Le bloc affiche « Non calculable », sans phrase d'explication (décision de Triko du 2026-12-14). Les deux cas s'affichent de la même façon (décision de Triko) : l'app n'a qu'à tester `tendance` nulle.
- **Infobulle** : il n'y en a pas à côté du titre.
  - Page chantier : l'explication va dans l'infobulle de la section « Avancement du chantier » (`SectionAvancementChantier.tsx`, contenus `aucunIndicateur`, `unSeulIndicateur` et `plusieursIndicateurs`), sous forme d'un paragraphe ajouté après celui sur la pondération. Cette infobulle n'explique aujourd'hui ni l'écart ni la tendance.
  - Rapport détaillé : on réécrit le paragraphe sur la tendance de `comparaisonDeLAvancementRegDep` et `comparaisonDeLAvancementNat`. Le titre du bloc, « Données de comparaison de l'avancement 2026 », a l'année codée en dur : il prend l'année du jalon sélectionné.
- **Texte de l'explication** :
  - « La dernière évolution compare les deux derniers taux d'avancement du chantier sur ce territoire, à ses deux dernières dates de mise à jour. »
  - « Les deux taux sont calculés sur les taux d'avancement {jalon par défaut} des indicateurs, quel que soit le jalon sélectionné. »
  - « Elle est en hausse si le taux arrondi a gagné au moins 1 point, en baisse s'il en a perdu au moins 1, stable sinon. »
  - « Selon la fréquence de mise à jour des indicateurs, les deux dates peuvent être séparées de quelques jours à plusieurs mois. »

### Accueil (tableau et tuiles) et tableau du rapport détaillé

- **En-tête de colonne** : « Dernière évolution » au lieu de « Tendance ». Il garde son infobulle (`listeDesChantiersHeaderTendance`), réécrite avec le même texte.
- **Badge** :
  - « En hausse », « En baisse » ou « Stable », avec l'icône et la couleur actuelles, sans le nombre de points ;
  - tendance non calculable (pas de taux précédent, ou taux non calculable) : un tiret simple « - » gris (décision de Triko du 2026-12-14), lu « Non calculable » par les lecteurs d'écran.
- **Pas d'infobulle sur le badge** (décision de Triko du 2026-12-07). Les deux taux, leurs dates et la note ne s'affichent que sur la page chantier et dans le rapport détaillé. Sur l'accueil, l'infobulle de l'en-tête dit sur quel jalon la tendance est calculée.
- **Tuiles sur mobile** : la tuile garde son design d'avant (décision de Triko du 2026-12-14, qui remplace la ligne « Dernière évolution » avec le badge seul du 2026-12-07) : la flèche colorée `PictoTendance` dans la grille, entre l'avancement et l'écart, lue sur la tendance du jalon par défaut. Tendance non calculable : pas de flèche.

### Albert

- La tendance vient de la ligne du jalon par défaut, pas du jalon demandé.
- `systemPrompt.ts` (ligne « Tendance : en hausse, en baisse ou stable ») et la description de `get_chantiers` le disent.
- Aucun champ n'est ajouté. « Stable » n'apparaît plus sans taux précédent : la tendance vaut alors `null`.

## Lecteurs à adapter

Tous lisent aujourd'hui `chantier_territoire.tendance` ou `*_valeur_precedente`. Ils doivent passer à la ligne de `chantier_territoire_jalon` du jalon par défaut :
- **page chantier** : `GetSituationChantierQuery.ts` ;
- **rapport détaillé** : `ChantierRapportDetailleContratV2.ts` (l.181, 199, 211, 279, 293, 311, 319, 339), `RapportDétailléChantier.tsx:63-64`, `Territoire.interface.ts:150-151` et `useRapportDétailléTableauChantiers.tsx` ;
- **accueil** : `ChantierAccueilContratV2.ts`, `useTableauChantiers.tsx`, `TableauChantiersTuileChantier.tsx`, `ChantierContrat.ts`, et `PrismaChantierRepository.ts` (l.67, 69, 76, 974) avec `PrismaChantier.ts:40, 49` ;
- **alertes et leurs filtres** : `Chantier.ts` (`estEnAlerteBaisse` sur le jalon par défaut, comme l'écart), `estEnAlerteTypeAlerte.ts` et `ChantiersSignalesDataFetcher.ts` ;
- **exports** : `PrismaIndicateurRepository.ts` (l.246, 450, 614, 721 : `chantierTendance`) et `ChantierPourExport.ts` ;
- **Albert** : `GetChantiersQuery.ts` (l.138 pour la tendance, l.220 pour le filtre).

## Tests

- **dbt**, tests unitaires du nouveau modèle dans `models/df3/4_compute/unit_tests.yml` :
  - le point actuel est égal à `taa_courant_ch` et à `date_ta` ;
  - jalon passé : la date précédente est antérieure à la date actuelle du jalon, et les VA postérieures sont ignorées ;
  - la dernière VA vient d'un indicateur de poids nul : elle ne compte pas parmi les dates ;
  - il n'y a pas de date précédente ;
  - un indicateur n'a pas de VA à la date précédente (taux précédent nul) ;
  - arrondis égaux avec des valeurs différentes (`STAGNATION`).
- **App** :
  - tests d'intégration des lecteurs modifiés sur la ligne du jalon par défaut, dont un cas où le jalon sélectionné n'est pas le jalon par défaut, et un cas sans point précédent (tendance nulle) ;
  - l'alerte « en baisse » se calcule sur le jalon par défaut ;
  - pas de test sur le texte des infobulles.
- **Seed e2e** : les CSV chargés par `\COPY` positionnel suivent la migration, comme à la PR 11.

## Laissé au builder

- Les noms exacts du modèle dbt, des colonnes et des champs de contrat, en suivant les conventions existantes.
- La façon d'obtenir le jalon par défaut côté serveur : reprendre le mécanisme qui alimente déjà `jalonParDefaut`.
- La factorisation éventuelle avec `compute_ta_ch_jalon`, sans refondre ce modèle.
- Partager ou non un composant entre `ColonneSituation` et `AvancementChantier` pour le bloc « Dernière évolution ».

## Description de la PR

- Une section déploiement : loin de :00, run dbt à lancer à la main juste après, et ce qui se passe si un run tombe entre les deux.
- Elle prévient l'équipe copilot :
  - `chantier_territoire.tendance`, `tendance_int_index` et les deux `*_valeur_precedente` disparaissent ;
  - la tendance passe dans `chantier_territoire_jalon` ;
  - copilot lit au moins `*_valeur_precedente` et `tendance` (par exemple dans `chantier_territoire_ta_par_jalon.sql`).

## Annexe : prototype SQL (base démo, tables temporaires, jalon 2026)

```sql
set statement_timeout = '600s';
create temp table va_ponderees as
select i.chantier_id, c.indic_id, c.zone_id, c.metric_date, c.vaca, c.vig
from df3.compute_ta_indic c
join raw_data.stg_ppg_metadata__indicateurs i on i.id = c.indic_id
join marts.int_ponderation_reelle p on p.indic_id = c.indic_id and p.zone_id = c.zone_id and p.poids_zone_reel > 0
where c.vaca is not null and c.metric_date <= date '2026-12-31';

create temp table dates2 as
select chantier_id, zone_id,
  max(metric_date) filter (where r = 1) as d1,
  max(metric_date) filter (where r = 2) as d2
from (select chantier_id, zone_id, metric_date, dense_rank() over (partition by chantier_id, zone_id order by metric_date desc) r
      from (select distinct chantier_id, zone_id, metric_date from va_ponderees) x) y
group by 1, 2;

create temp table prec2 as
with ta_indic_point as (
  select distinct on (d.chantier_id, d.zone_id, t.indic_id)
    d.chantier_id, d.zone_id, t.indic_id, t.metric_date, t.vaca, t.vig
  from dates2 d join va_ponderees t on t.chantier_id = d.chantier_id and t.zone_id = d.zone_id and t.metric_date <= d.d2
  where d.d2 is not null
  order by d.chantier_id, d.zone_id, t.indic_id, t.metric_date desc
),
avec_cible as (
  select x.*, vca.vca,
    case
      when par.tendance in ('HAUSSE','STABLE') then
        case when x.vig >= vca.vca and x.vaca >= vca.vca then 100 when x.vig >= vca.vca and x.vaca < vca.vca then 0 else 100 * (x.vaca - x.vig) / (vca.vca - x.vig) end
      when par.tendance = 'BAISSE' then
        case when x.vig <= vca.vca and x.vaca <= vca.vca then 100 when x.vig <= vca.vca and x.vaca > vca.vca then 0 else 100 * (x.vaca - x.vig) / (vca.vca - x.vig) end
    end as ta_brut
  from ta_indic_point x
  left join df3.get_vca_jalon vca on vca.indic_id = x.indic_id and vca.zone_id = x.zone_id and vca.jalon = 2026
  left join raw_data.metadata_parametrage_indicateurs par on par.indic_id = x.indic_id
),
pond as (
  select a.*, greatest(least(a.ta_brut, 100), 0) * 0.01 * p.poids_zone_reel as ta_pond
  from avec_cible a join marts.int_ponderation_reelle p on p.indic_id = a.indic_id and p.zone_id = a.zone_id
),
ch as (
  select chantier_id, zone_id, count(indic_id) n,
    case when bool_or(ta_pond is null) then null else round(least(greatest(sum(ta_pond)::numeric, 0), 100), 3) end as ta,
    max(metric_date) as date_ta
  from pond group by 1, 2
)
select ch.chantier_id, ch.zone_id, ch.date_ta, case when ch.n = e.n_indic_in_ta_expected then ch.ta end as ta
from ch left join df3.get_n_indic_in_ta_expected e on e.chantier_id = ch.chantier_id and e.zone_id = ch.zone_id;

create temp table comp2 as
select ct.id, ct.territoire_code, ct.tendance as tendance_actuelle,
  ctj.taux_avancement as ta_jalon, ctj.date_taux_avancement as date_jalon, d.d1, p.ta as prec, p.date_ta as date_prec,
  case when ctj.taux_avancement is null then null
       when p.ta is null then 'SANS_PRECEDENT'
       when round(ctj.taux_avancement) > round(p.ta) then 'HAUSSE'
       when round(ctj.taux_avancement) < round(p.ta) then 'BAISSE'
       else 'STAGNATION' end as tendance_nouvelle
from public.chantier_territoire ct
join public.territoire terr on terr.code = ct.territoire_code
left join public.chantier_territoire_jalon ctj on ctj.id = ct.id and ctj.territoire_code = ct.territoire_code and ctj.jalon = 2026
left join dates2 d on d.chantier_id = ct.id and d.zone_id = terr.zone_id
left join prec2 p on p.chantier_id = ct.id and p.zone_id = terr.zone_id
where ct.est_applicable;

```
