# PR 14 : une tendance par jalon, affichée sur le jalon par défaut. Plan d'implémentation

> **Pour les agents :** sous-skill requis : superpowers:subagent-driven-development ou superpowers:executing-plans, pour exécuter ce plan tâche par tâche. Les étapes utilisent la syntaxe à cocher (`- [ ]`).

**Objectif :** dbt calcule, pour chaque chantier × territoire × jalon, le taux précédent, sa date et la tendance. L'app lit partout la ligne du jalon par défaut et l'affiche en « Dernière évolution » datée. Le tout dans une seule PR.

**Architecture :**
- un nouveau modèle dbt `compute_tendance_ch_jalon`, exposé par `chantier_territoire_jalon` ;
- une migration ajoute trois colonnes à `chantier_territoire_jalon` et en supprime quatre de `chantier_territoire` ;
- côté serveur, un type partagé `DerniereEvolution`, construit à partir de la ligne du jalon par défaut, remplace la tendance et la valeur précédente lues sur `chantier_territoire` ;
- côté client, un bloc et une cellule de tableau réutilisés partout, et un texte d'explication unique.

**Stack :** dbt-core 1.11 (dbt-postgres), Prisma 7, PostgreSQL, Next.js, tRPC, Vitest, DSFR/Tailwind.

**Spec :** `apps/pilote-ppg/docs/superpowers/specs/2026-12-03-tendance-sans-mandat-design.md`. Maquettes : https://claude.ai/artifact/PEJpoyvWmKrqFpcyzN1JdP

Sauf mention contraire, les commandes se lancent depuis `apps/pilote-ppg` du worktree `tendance-sans-mandat-b62765`, et les chemins sont relatifs à ce dossier. Les commandes dbt se lancent depuis `apps/pilote-ppg-data-management` du worktree, avec `V=/Users/tristanconti/Documents/pilote-2/apps/pilote-ppg-data-management/.venv/bin`.

## Contraintes globales

- **Bases** :
  - `postgres-pilote-demo` (base `pilote_demo`, utilisateur `pilote`) est une copie de prod, en **lecture seule** : pas de `dbt run/build/seed`, pas de `prisma migrate`. On n'y lance que des `SELECT` dans une transaction `READ ONLY`.
  - On n'écrit pas dans la base `postgres` de `postgres-pilote-test` (base de test partagée). On écrit seulement dans deux copies jetables, créées puis supprimées par ce plan : `pilote_test_pr14` (tests de l'app) et `pilote_dbt_pr14` (tests unitaires dbt).
  - Pas de `sqlfluff fix` : `sqlfluff lint` seulement.
- **Noms fixés** :
  - colonnes de `chantier_territoire_jalon` : `taux_avancement_precedent` (`DOUBLE PRECISION`), `date_taux_avancement_precedent` (`DATE`), `tendance` (`"public"."type_tendance"`) ;
  - colonnes supprimées de `chantier_territoire` : `tendance`, `tendance_int_index`, `taux_avancement_mandat_valeur_precedente`, `date_taux_avancement_mandat_valeur_precedente` ;
  - migration : `src/database/prisma/migrations/20261203140000_tendance_par_jalon/migration.sql` ;
  - modèle dbt : `models/df3/4_compute/compute_tendance_ch_jalon.sql`.
- **Le modèle `chantier_territoire.sql` ne change pas** : il produit encore les quatre colonnes supprimées, que le `MERGE` ignore (spec, « Une seule PR »). La PR 12 les retirera.
- **Textes affichés, mot pour mot**, `{jalon}` valant le jalon par défaut :
  - titre : « Dernière évolution » ;
  - note : « Calculée sur les taux d'avancement {jalon} des indicateurs. » ;
  - tendance nulle : « Non calculable », puis « Il faut deux taux d'avancement {jalon} à deux dates différentes pour la calculer. » ;
  - explication (4 paragraphes) : le texte de la spec, section « Texte de l'explication ».
- **Badges** : « En hausse », « En baisse », « Stable » (`BadgeTendance` actuel), sans nombre de points.
- **Dates affichées** : `PiloteDateFormatter.isoMonthFranceMetropolitaine` (MM/yyyy, fuseau Europe/Paris), jamais `formaterDate` (fuseau du navigateur). **Taux affichés** : `taux.toFixed(0) + "%"`.
- **Jalon par défaut côté serveur** : `getAnneeDateDeBascule(new Date(), configuration().dateBasculeAffichageValeursAnneePrecedente)`, ou `recupererJalon(undefined)`. On le passe en paramètre `jalonParDefaut: number` aux requêtes et repositories, comme le fait déjà `listChantiersHabilitesByTerritoire`.
- **Pas de test client** (aucun précédent sur ces composants) et pas de test sur le texte des infobulles, du prompt ou des descriptions d'Albert. Pas de `pnpm eval`.
- **Pas de commit, de push ni de PR** sans demande explicite de Triko (tâche 12). Prettier sur les seuls fichiers modifiés. Textes, commentaires et commits en français.

## Points à surveiller à la relecture

1. **Jalon sélectionné différent du jalon par défaut** : la tendance doit venir de la ligne du jalon par défaut, et le reste (écart, taux) du jalon sélectionné. Tests : tâches 4, 5, 6 et 7.
2. **Pas de ligne pour le jalon par défaut** (couple sans ligne `chantier_territoire_jalon`) : tendance `null`, bloc « Non calculable », pas d'erreur. Tests : tâches 4 et 5.
3. **Branches nationale et DROM des contrats** (`ChantierAccueilContratV2`, `ChantierRapportDetailleContratV2`, `ChantierContrat`) : elles lisaient `chantierMailleNationale.tendance` par un autre chemin, facile à oublier. Test : tâche 5 (cas NAT-FR).
4. **Un lecteur invisible pour `tsc`** (`$queryRaw`, fichier `.sql`, script, CSV) qui lit encore une colonne supprimée : il casserait en prod. Vérification : `git grep` de la tâche 11.
5. **Une date dans le fuseau du navigateur** : `formaterDate` afficherait « 06/2026 » pour 2026-07-01 à un utilisateur des DROM. Vérification : `git grep` de la tâche 11.

---

### Task 1: modèle dbt `compute_tendance_ch_jalon` et ses tests unitaires

**Fichiers :**
- Créer : `apps/pilote-ppg-data-management/models/df3/4_compute/compute_tendance_ch_jalon.sql`
- Modifier : `apps/pilote-ppg-data-management/models/df3/4_compute/unit_tests.yml` (ajout en fin de fichier), `apps/pilote-ppg-data-management/models/df3/4_compute/schema.yml` (description du modèle)

**Interfaces :**
- Lit : `compute_ta_ch_jalon` (`chantier_id`, `zone_id`, `jalon`, `taa_courant_ch`, `date_ta`), `compute_ta_indic` (`indic_id`, `zone_id`, `metric_date`, `vaca`, `vig`), `stg_ppg_metadata__indicateurs` (`id`, `chantier_id`), `int_ponderation_reelle` (`indic_id`, `zone_id`, `poids_zone_reel`, en pourcentage), `get_vca_jalon` (`indic_id`, `zone_id`, `jalon`, `vca`), `source('ppg_metadata', 'metadata_parametrage_indicateurs')` (`indic_id`, `tendance`), `get_n_indic_in_ta_expected` (`chantier_id`, `zone_id`, `n_indic_in_ta_expected`).
- Produit : une ligne par ligne de `compute_ta_ch_jalon`, avec `chantier_id`, `zone_id`, `jalon`, `taux_avancement_precedent` (NUMERIC, 3 décimales), `date_taux_avancement_precedent` (DATE), `tendance` (**TEXT** : `'HAUSSE'`, `'BAISSE'`, `'STAGNATION'` ou NULL). Le cast en `TYPE_TENDANCE` se fait à l'exposition (tâche 2), parce qu'une fixture de test unitaire ne sait pas caster vers une énumération.

- [ ] **Étape 1 : préparer le terrain.**
  - `ln -s /Users/tristanconti/Documents/pilote-2/apps/pilote-ppg-data-management/dbt_packages apps/pilote-ppg-data-management/dbt_packages` (le worktree n'a pas les paquets). Ce lien n'est pas ignoré par git (`dbt_packages/` ne vise que les dossiers) : ne jamais le versionner, il est supprimé à la tâche 11, étape 6.
  - Base jetable pour les tests unitaires, avec seulement la structure de la démo :
    ```bash
    docker exec postgres-pilote-test createdb -U postgres pilote_dbt_pr14
    docker exec postgres-pilote-demo pg_dump -U pilote -d pilote_demo --schema-only --no-owner --no-privileges -n df3 -n marts -n raw_data -n public \
      | docker exec -i postgres-pilote-test psql -q -U postgres -d pilote_dbt_pr14
    ```
  - Variables pour viser cette base : `export PGHOST=localhost PGPORT=7433 PGUSER=postgres PGPASSWORD=postgres PGDATABASE=pilote_dbt_pr14 DBT_TARGET=prod`.

- [ ] **Étape 2 : écrire le test unitaire `test_compute_tendance_ch_jalon`** dans `unit_tests.yml`, au format des tests existants (`format: sql` si une colonne d'entrée est une énumération ou un tableau).
  - Pour tous les indicateurs : zone `D29`, `vig = 0`, sens `HAUSSE` dans `metadata_parametrage_indicateurs`, `vca = 100` pour le jalon de la ligne. Le taux d'un indicateur vaut donc sa VA.
  - Une ligne de `compute_ta_ch_jalon` par chantier (jalon 2026 sauf CH-C), et `n_indic_in_ta_expected` = nombre d'indicateurs de poids > 0.
  - Description du test : un tiret par cas, comme `test_get_date_pro_maj_indic_par_zone`.

  | Chantier | Indicateurs (poids) et VA | Point actuel (`taa_courant_ch`, `date_ta`) | Attendu (`taux_avancement_precedent`, `date_taux_avancement_precedent`, `tendance`) |
  |---|---|---|---|
  | CH-A, hausse | A1 (50) : 2025-12-01 → 40, 2026-07-01 → 60 ; A2 (50) : 2025-12-01 → 50 | 55, 2026-07-01 | 45.000, 2025-12-01, HAUSSE |
  | CH-B, VA d'un indicateur de poids nul ignorée | B1 (100) : 2026-03-01 → 30, 2026-06-01 → 32 ; B2 (**0**) : 2026-05-01 → 80 | 32, 2026-06-01 | 30.000, **2026-03-01**, HAUSSE |
  | CH-C, jalon passé (ligne jalon **2024**, `vca` jalon 2024 = 100) | C1 (100) : 2024-06-01 → 10, 2024-12-01 → 20, 2025-06-01 → 90 | 20, 2024-12-01 | 10.000, 2024-06-01, HAUSSE |
  | CH-D, pas de date précédente | D1 (100) : 2026-04-01 → 50 | 50, 2026-04-01 | NULL, NULL, NULL |
  | CH-E, indicateur sans VA à la date précédente | E1 (50) : 2026-01-01 → 40, 2026-08-01 → 50 ; E2 (50) : 2026-08-01 → 60 | 55, 2026-08-01 | NULL, NULL, NULL |
  | CH-F, arrondis égaux | F1 (100) : 2026-02-01 → 44.6, 2026-05-01 → 45.4 | 45.4, 2026-05-01 | 44.600, 2026-02-01, STAGNATION |
  | CH-G, taux actuel nul | G1 (100) : 2026-02-01 → 10 | NULL, NULL | NULL, NULL, NULL |
  | CH-H, baisse | H1 (100) : 2026-01-01 → 70, 2026-03-01 → 60 | 60, 2026-03-01 | 70.000, 2026-01-01, BAISSE |

- [ ] **Étape 3 : vérifier que le test échoue.** `cd apps/pilote-ppg-data-management && $V/dbt test --select "compute_tendance_ch_jalon,test_type:unit"`. Attendu : échec, le modèle n'existe pas.

- [ ] **Étape 4 : écrire le modèle** (`{{ config(materialized='table') }}`), en suivant les étapes 1 à 4 de la section « Calcul dans dbt » de la spec. Les CTE :
  - `point_actuel` : `compute_ta_ch_jalon` ;
  - `va_ponderees` : les lignes de `compute_ta_indic` avec `vaca` non nulle, jointes à `stg_ppg_metadata__indicateurs` (pour `chantier_id`) et à `int_ponderation_reelle` avec `poids_zone_reel > 0` ;
  - `date_precedente` : par ligne de `point_actuel`, `MAX(metric_date)` des `va_ponderees` du même chantier × zone, strictement antérieure à `date_ta` ;
  - `va_a_la_date_precedente` : par chantier × zone × jalon × indicateur, la dernière `va_ponderees` dont `metric_date <= date_precedente` (`DISTINCT ON` ou `ROW_NUMBER`) ;
  - `ta_indic_precedent` : jointure à `get_vca_jalon` (même jalon) et à `metadata_parametrage_indicateurs` en `INNER JOIN` sur `tendance IS NOT NULL` (comme `compute_ta_indic_jalon`), macro `compute_ta('vig', 'vca', 'vaca', 'tendance')`, borné à [0, 100], multiplié par `0.01 * poids_zone_reel` ;
  - `ta_ch_precedent` : agrégation identique à `ta_ch_int` de `compute_ta_ch_jalon` (`COUNT`, `BOOL_OR(... IS NULL)` → NULL, `ROUND(LEAST(GREATEST(SUM, 0), 100), 3)`, date = `MAX(metric_date)`) ;
  - sélection finale : `LEFT JOIN` de `point_actuel` vers `ta_ch_precedent` et `get_n_indic_in_ta_expected`. Le taux précédent est NULL si le nombre d'indicateurs diffère du nombre attendu, et la date l'est quand le taux l'est. `tendance` : NULL si `taa_courant_ch` ou le taux précédent est nul, sinon comparaison de `ROUND(taa_courant_ch)` et `ROUND(taux_avancement_precedent)`.
  - Ne pas utiliser `get_max_date_vaca_ch`.

- [ ] **Étape 5 : vérifier que le test passe.** Même commande qu'à l'étape 3. Attendu : `PASS=1`.

- [ ] **Étape 6 : contrôle sur les données de la démo, en lecture seule.**
  - `PGHOST=localhost PGPORT=9988 PGUSER=pilote PGDATABASE=pilote_demo PGPASSWORD="$(docker exec postgres-pilote-demo printenv POSTGRES_PASSWORD)" $V/dbt compile --select compute_tendance_ch_jalon`. dbt ne fait que lire : il compile le SQL dans `target/compiled/`.
  - Exécuter ce SQL dans `BEGIN TRANSACTION READ ONLY; … ROLLBACK;` sur `postgres-pilote-demo`, joint à `public.chantier_territoire` (`est_applicable`), `public.territoire` et `public.chantier_territoire_jalon` du jalon 2026, comme `comp2` dans l'annexe de la spec.
  - Attendu pour le jalon 2026 (Mesures de la spec) :
    - CH-061, REG-27 : 45 % le 2025-12-01, puis 51 %, HAUSSE ;
    - 6 553 couples avec une tendance et 357 sans taux précédent, parmi les 6 910 qui ont un taux 2026.
  - Un écart de quelques unités vient de l'arrondi à 2 décimales du taux de chaque indicateur (`ta_decimales`), que le prototype n'appliquait pas. Un écart plus grand : s'arrêter et comparer au prototype.

- [ ] **Étape 7 : documenter et linter.**
  - `schema.yml` : description du modèle (une phrase par étape du calcul) et des trois colonnes produites.
  - `DBT_TARGET=local $V/dbt parse`, puis `DBT_TARGET=local $V/sqlfluff lint models/df3/4_compute/compute_tendance_ch_jalon.sql`. Attendu : aucune erreur.

### Task 2: exposition dans `chantier_territoire_jalon`

**Fichiers :**
- Modifier : `apps/pilote-ppg-data-management/models/exposition/chantier/chantier_territoire_jalon.sql`, `apps/pilote-ppg-data-management/models/exposition/chantier/schema.yml` (l.4-13)

**Interfaces :**
- Lit : `compute_tendance_ch_jalon` (tâche 1).
- Produit : trois colonnes de plus en fin de `SELECT`, dans cet ordre : `taux_avancement_precedent`, `date_taux_avancement_precedent::DATE`, `tendance::TYPE_TENDANCE`.

- [ ] **Étape 1 :** ajouter un `LEFT JOIN {{ ref('compute_tendance_ch_jalon') }}` sur `chantier_id = meta_ch.id`, `zone_id = territoire.zone_id` et `jalon = jalons_a_considerer.jalon`, et les trois colonnes au `SELECT`.
- [ ] **Étape 2 :** décrire les trois colonnes dans `schema.yml`, en précisant que l'app lit la tendance du jalon par défaut.
- [ ] **Étape 3 :** compiler (même commande que la tâche 1, étape 6, sur `chantier_territoire_jalon`), puis lancer en lecture seule sur la démo `SELECT tendance, count(*) FROM (<sql compilé>) t WHERE jalon = 2026 GROUP BY 1`. Attendu : la même répartition que la tâche 1, étape 6, plus les couples non applicables.
- [ ] **Étape 4 :** `DBT_TARGET=local $V/dbt parse` et `$V/sqlfluff lint` sur le fichier. Attendu : aucune erreur.

### Task 3: migration, schéma Prisma et seed e2e

**Fichiers :**
- Créer : `src/database/prisma/migrations/20261203140000_tendance_par_jalon/migration.sql`
- Modifier : `src/database/prisma/schema.prisma` (`chantier_territoire` l.136-137 et 142-143, `chantier_territoire_jalon` l.158-175), `tests/seed/public/chantier_territoire.csv`, `tests/seed/public/chantier_territoire_jalon.csv`

**Interfaces :**
- Produit : les champs Prisma `chantier_territoire_jalon.taux_avancement_precedent Float?`, `date_taux_avancement_precedent DateTime? @db.Date`, `tendance type_tendance?`. Les quatre champs de `chantier_territoire` disparaissent.

- [ ] **Étape 1 :** écrire la migration, au format de `20261203120000_supprime_mandat_et_barometre` :
  ```sql
  -- Tendance : calculée par dbt pour chaque jalon (dernière évolution), et non plus sur le mandat.
  ALTER TABLE "public"."chantier_territoire_jalon"
    ADD COLUMN "taux_avancement_precedent" DOUBLE PRECISION,
    ADD COLUMN "date_taux_avancement_precedent" DATE,
    ADD COLUMN "tendance" "public"."type_tendance";

  -- dbt produit encore ces colonnes dans chantier_territoire.sql : le MERGE les ignore. La PR 12 les retire du modèle.
  ALTER TABLE "public"."chantier_territoire"
    DROP COLUMN "tendance",
    DROP COLUMN "tendance_int_index",
    DROP COLUMN "taux_avancement_mandat_valeur_precedente",
    DROP COLUMN "date_taux_avancement_mandat_valeur_precedente";
  ```
- [ ] **Étape 2 :** éditer `schema.prisma` à la main (pas de `prisma format`), puis `pnpm exec prisma generate`.
- [ ] **Étape 3 :** copie de la base de test, comme la tâche 1 du plan de la PR 11 (`docs/superpowers/plans/2026-12-03-migration-suppression-mandat.md`) :
  ```bash
  docker exec postgres-pilote-test createdb -U postgres pilote_test_pr14
  docker exec postgres-pilote-test sh -c 'pg_dump -U postgres postgres | psql -q -U postgres -d pilote_test_pr14'
  export DATABASE_URL="$(grep '^DATABASE_URL=' .env.test | cut -d= -f2- | sed -E 's#/[^/?]+(\?|$)#/pilote_test_pr14\1#')"
  pnpm exec prisma migrate deploy
  ```
  Attendu : `20261203140000_tendance_par_jalon` appliquée. Garder ce `DATABASE_URL` pour toutes les commandes de test des tâches 4 à 11.
- [ ] **Étape 4 : seed e2e.** Les `\COPY` de `tests/seed/seed.sh` sont positionnels.
  - `chantier_territoire.csv` : retirer les colonnes `taux_avancement_mandat_valeur_precedente`, `tendance`, `tendance_int_index` et `date_taux_avancement_mandat_valeur_precedente`. Utiliser un script jetable (dans le scratchpad) qui découpe chaque ligne en champs bruts en suivant les guillemets CSV et recopie tel quel le texte des champs gardés, comme à la PR 11.
  - `chantier_territoire_jalon.csv` : ajouter `,taux_avancement_precedent,date_taux_avancement_precedent,tendance` à l'en-tête et `,,,` à chaque ligne.
- [ ] **Étape 5 : contrôle de structure.** Pour chaque CSV, comparer l'en-tête et le nombre de champs de chaque ligne à `SELECT string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema='public' AND table_name='<table>'` sur `pilote_test_pr14`. Attendu : mêmes noms dans le même ordre, sauf l'inversion déjà connue des deux derniers en-têtes de `chantier_territoire.csv` (valeurs toutes à `{}`).

### Task 4: type `DerniereEvolution` et page chantier côté serveur

**Fichiers :**
- Modifier : `src/shared/chantier/Chantier.interface.ts` (après `ChantierTendance`, l.59)
- Créer : `src/server/chantiers/domain/derniereEvolution.ts`
- Modifier : `src/server/chantiers/infrastructure/queries/GetSituationChantierQuery.ts`, `src/server/chantiers/infrastructure/trpc/chantier.ts` (l.144-150)
- Test : `src/server/chantiers/__tests__/infrastructure/queries/GetSituationChantierQuery.integration.test.ts`

**Interfaces :**
- Produit :
  ```ts
  export type DerniereEvolution = {
    jalon: number; // jalon par défaut, sur lequel elle est calculée
    tendance: ChantierTendance | null;
    tauxAvancement: number | null;
    dateTauxAvancement: string | null; // ISO
    tauxAvancementPrecedent: number | null;
    dateTauxAvancementPrecedent: string | null; // ISO
  };
  ```
  - `versDerniereEvolution(ligne: Pick<chantier_territoire_jalon, "tendance" | "taux_avancement" | "date_taux_avancement" | "taux_avancement_precedent" | "date_taux_avancement_precedent"> | undefined, jalonParDefaut: number): DerniereEvolution`. Sans ligne, tout est `null` sauf `jalon`. Les dates passent par `toISOString()`.
  - `SituationChantierViewModel` : `{ ecart, mediane, derniereEvolution: DerniereEvolution }` (les champs `tendance`, `tauxAvancementPrecedent` et `dateTauxAvancementPrecedent` disparaissent).
  - La requête prend `jalonParDefaut: number` en plus de `jalon`. L'entrée tRPC `recupererSituationChantier` gagne `jalonParDefaut: z.number()`.

- [ ] **Étape 1 : adapter les 4 tests existants** : la tendance et le taux précédent passent sur la ligne `chantierTerritoireJalon` du jalon par défaut, et l'assertion porte sur `derniereEvolution`.
- [ ] **Étape 2 : ajouter deux tests.**
  - `"lit la dernière évolution sur le jalon par défaut quand un autre jalon est sélectionné"` : lignes jalon 2025 (`tendance: "BAISSE"`, `ecart: -3`) et jalon 2026 (`tendance: "HAUSSE"`, `taux_avancement: 51`, `date_taux_avancement: 2026-07-01`, `taux_avancement_precedent: 45`, `date_taux_avancement_precedent: 2025-12-01`) ; requête avec `jalon: 2025, jalonParDefaut: 2026`. Attendu : `ecart` vaut −3, et `derniereEvolution` vaut `{ jalon: 2026, tendance: "HAUSSE", tauxAvancement: 51, dateTauxAvancement: "2026-07-01T00:00:00.000Z", tauxAvancementPrecedent: 45, dateTauxAvancementPrecedent: "2025-12-01T00:00:00.000Z" }`.
  - `"renvoie une dernière évolution vide sans ligne pour le jalon par défaut"` : seule une ligne jalon 2025 ; attendu `derniereEvolution` = `{ jalon: 2026, tendance: null, …: null }`.
- [ ] **Étape 3 :** `pnpm exec vitest run --project server-integration src/server/chantiers/__tests__/infrastructure/queries/GetSituationChantierQuery.integration.test.ts`. Attendu : échec.
- [ ] **Étape 4 :** écrire le type, `versDerniereEvolution`, la requête (lecture par la clé `id_territoire_code_jalon` avec `jalon: jalonParDefaut`) et l'entrée tRPC.
- [ ] **Étape 5 :** relancer le test. Attendu : 6 tests verts.

### Task 5: contrats de l'accueil, du rapport détaillé et de la page chantier

**Fichiers :**
- Modifier :
  - `src/server/chantiers/domain/PrismaChantier.ts` (l.29-32, 40, 42, 49) et `src/server/chantiers/infrastructure/adapters/PrismaChantierRepository.ts` (`chantierTerritoireSelect` l.60-89, `recupererLesEntreesDUnChantier` l.514) ;
  - `src/server/chantiers/app/contrats/ChantierAccueilContratV2.ts` (l.26, 77, 112, 125, 135, 154-157, 164, 268) ;
  - `src/server/chantiers/app/contrats/ChantierRapportDetailleContratV2.ts` (l.29, 34, 45, 114, 118, 123, 170-212, 279, 292-294, 310-340, 422-438) ;
  - `src/server/chantiers/app/contrats/ChantierContrat.ts` (l.46, 126), `src/server/chantiers/usecases/RecupererChantierUseCase.ts` (l.50-72), `src/pages/chantier/[id]/[territoireCode].tsx` (l.41-46, 97), `src/pages/chantier/[id]/indicateurs.tsx` (l.69) ;
  - `src/shared/chantier/Chantier.interface.ts` (`ChantierVueDEnsemble`, l.61-77), `src/client/hooks/useVueDEnsemble.ts` (l.17, 42).
- Test : `src/server/chantiers/__tests__/usecases/RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2.integration.test.ts` ; créer `src/server/chantiers/__tests__/usecases/RecupererChantiersAccessiblesEnLectureUseCaseV2.integration.test.ts`, sur le même modèle.

**Interfaces :**
- Consomme : `DerniereEvolution`, `versDerniereEvolution` (tâche 4).
- Produit :
  - `chantierTerritoireSelect` lit `tendance`, `taux_avancement_precedent` et `date_taux_avancement_precedent` sur les jalons, plus rien sur `chantier_territoire` ;
  - `ChantierAccueilContratV2` et `ChantierRapportDetailleContrat` : `tendance` vient de la ligne du jalon par défaut, et un champ `derniereEvolution: DerniereEvolution` est ajouté ;
  - le rapport perd `avancementPrecedent` et `dateTauxAvancementMandatValeurPrecedente` ;
  - `ChantierVueDEnsemble` gagne `derniereEvolution` ;
  - `recupererLesEntreesDUnChantier(…, jalon, jalonParDefaut)` charge `jalon: { in: [jalon, jalonParDefaut] }` : `ChantierContrat` lit les valeurs sur `.find(j => j.jalon === jalon)` (au lieu de `.at(0)`) et la tendance sur la ligne du jalon par défaut ;
  - `RecupererChantierUseCase.run(…, jalon, jalonParDefaut)`, que les deux pages appellent avec le jalon par défaut, calculé à part.
- Inchangés : `Chantier.filterByAlertes` et les tris par tendance (`RecupererChantiersAccessiblesEnLectureUseCaseV2.ts` l.155-180, `…RapportDetailleV2.ts` l.157-182). Ils lisent `tendance`, qui vient désormais du jalon par défaut.

- [ ] **Étape 1 : écrire les tests**, avec `JALON_SELECTIONNE = 2025` et `JALON_PAR_DEFAUT = 2026`.
  - **Rapport détaillé** :
    - `"lit la tendance et la dernière évolution sur le jalon par défaut"` : un chantier en DEPT avec une ligne 2025 `BAISSE` et une ligne 2026 `HAUSSE` (taux 51, précédent 45). Attendu : `tendance` vaut `"HAUSSE"` et `derniereEvolution.jalon` vaut 2026.
    - Même test en `NAT-FR`.
  - **Accueil V2** :
    - `"filtre les chantiers en baisse sur le jalon par défaut"` : le chantier A a une ligne 2026 `BAISSE` et une ligne 2025 `HAUSSE`, le chantier B l'inverse. Avec le filtre `estEnAlerteBaisse` et le jalon 2025 sélectionné, attendu : A seul.
    - `"renvoie une dernière évolution vide sans ligne pour le jalon par défaut"`.
- [ ] **Étape 2 :** `pnpm exec vitest run --project server-integration <les deux fichiers>`. Attendu : échec.
- [ ] **Étape 3 :** adapter le select, les deux contrats (branches locale, nationale et DROM), `ChantierContrat`, le use case et les pages.
- [ ] **Étape 4 :** relancer les tests, puis `src/server/chantiers/__tests__/infrastructure/adapters/PrismaChantierRepository.integration.test.ts`. Attendu : tout vert.

### Task 6: chantiers signalés et exports

**Fichiers :**
- Modifier :
  - `src/server/chantiers/infrastructure/queries/ChantiersSignalesDataFetcher.ts` (l.7, 41, 47) ;
  - `src/server/chantiers/infrastructure/adapters/PrismaIndicateurRepository.ts` (l.246-247, 450, 614-616, 721-722) ;
  - `src/server/chantiers/infrastructure/adapters/PrismaChantierRepository.ts` (`recupererPourExports`, l.974).
- Test : `src/server/chantiers/__tests__/infrastructure/queries/ChantiersSignalesDataFetcher.integration.test.ts`, `GetChantiersSignalesQuery.integration.test.ts`, `GetChantiersSignalesDetailQuery.integration.test.ts`, `src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts` (`#recupererPourExports`, l.7024)

**Interfaces :**
- Inchangés : les types `ChantierTerritoireSignale.tendance`, `IndicateurPourExport.chantierTendance`, `HistoriqueIndicateurPourExport.chantierTendance` et `ChantierPourExport.tendance`. Seule la source change : la ligne jalon déjà lue (paramètre `jalon` du data fetcher, `jalonParDefaut` des exports).

- [ ] **Étape 1 :** dans les tests existants, déplacer `tendance` de `chantierTerritoire` vers la ligne `chantierTerritoireJalon` du jalon passé à la requête. Ajouter à `#recupererPourExports` (indicateurs) le cas `"lit la tendance du chantier sur le jalon par défaut"` : ligne jalon sélectionné `HAUSSE`, ligne jalon par défaut `BAISSE`, attendu `chantierTendance: "BAISSE"`.
- [ ] **Étape 2 :** lancer ces fichiers. Attendu : échec.
- [ ] **Étape 3 :** lire `tendance` sur la ligne jalon dans les trois fichiers.
- [ ] **Étape 4 :** relancer, avec `src/server/chantiers/__tests__/usecases/ExportCsvDesHistoriquesIndicateursUseCase.integration.test.ts`. Attendu : tout vert.

### Task 7: Albert

**Fichiers :**
- Modifier : `src/server/chantiers/query/GetChantiersQuery.ts` (l.34, 58, 89, 138, 210-222) et ses appelants (listés par `tsc`), `src/server/albert/systemPrompt.ts` (l.87), `src/server/albert/tools/getChantiers.ts` (l.55-58, 217-227)
- Test : `src/server/chantiers/__tests__/query/GetChantiersQuery.integration.test.ts`

**Interfaces :**
- `GetChantiersQuery` reçoit `jalonParDefaut: number`, obligatoire. Les appelants passent `recupererJalon(undefined)`.
- L'include charge `jalon: { in: [params.jalon, jalonParDefaut] }`. `tendance` se lit sur la ligne du jalon par défaut, le reste sur celle de `params.jalon`.
- Le filtre `params.tendance` devient `chantier_territoire_jalon: { some: { jalon: jalonParDefaut, tendance: params.tendance } }`.
- `ChantierResult.tendance` ne change pas de type.

- [ ] **Étape 1 : deux tests.**
  - `"renvoie la tendance du jalon par défaut quel que soit le jalon demandé"` : jalon demandé 2025 `BAISSE`, jalon par défaut 2026 `HAUSSE` ; attendu `tendance: "HAUSSE"`.
  - `"filtre sur la tendance du jalon par défaut"` : deux chantiers, filtre `tendance: "HAUSSE"` ; attendu : celui dont la ligne 2026 est `HAUSSE`.
- [ ] **Étape 2 :** lancer le fichier. Attendu : échec.
- [ ] **Étape 3 :** implémenter la requête et les appelants. Textes :
  - `systemPrompt.ts`, l.87 : « - Tendance : la dernière évolution du taux d'avancement (en hausse, en baisse ou stable). Elle est toujours calculée sur le jalon par défaut, quel que soit le jalon demandé, et absente quand elle n'est pas calculable. » ;
  - `getChantiers.ts` : même précision dans le `describe` du filtre et dans la phrase « Pour chacun : … tendance … ».
- [ ] **Étape 4 :** relancer le fichier, avec `GetChantiersEnRetardQuery` et `GetChantiersEnDifficulteQuery`, ainsi que `src/server/albert/__tests__/tools/libelles.unit.test.ts`. Attendu : vert. Ne pas lancer `pnpm eval`.

### Task 8: bloc « Dernière évolution » et page chantier côté client

**Fichiers :**
- Créer :
  - `src/client/components/_commons/DerniereEvolution/DerniereEvolutionBloc.tsx` ;
  - `src/client/components/_commons/DerniereEvolution/explicationDerniereEvolution.tsx`.
- Modifier :
  - `src/pages/chantier/[id]/[territoireCode].tsx` (props, l.232) et `PageChantierServerSideContext.tsx` (`jalonParDefaut`) ;
  - `src/client/components/PageChantier/AvancementChantierWidget/ColonneSituation.tsx` (l.26-29, 64-93) ;
  - `src/client/components/PageChantier/sections/SectionAvancementChantier.tsx` (l.9-29) ;
  - `tests/pages/page-chantier.ts` (l.81 : `/^Dernière évolution$/`).

**Interfaces :**
- Consomme : `SituationChantierViewModel.derniereEvolution` et l'entrée tRPC `jalonParDefaut` (tâche 4).
- Produit :
  - `DerniereEvolutionBloc: FC<{ derniereEvolution: DerniereEvolution; estArchive?: boolean }>`. Il affiche le titre, puis :
    - si `tendance` est `null` : « Non calculable » et sa phrase ;
    - sinon : `BadgeTendance`, la ligne « {taux précédent} en {date} → {taux actuel} en {date} » (précédent en gris, actuel en `text-primary`, `<span class="sr-only">puis</span>` à la place de la flèche) et la note.
  - `explicationDerniereEvolution(jalonParDefaut: number): JSX.Element` : les 4 paragraphes de la spec, dans le style des infobulles (`text-sm print:text-base`).

- [ ] **Étape 1 :** exposer `jalonParDefaut` dans les props de la page et dans le contexte. `ColonneSituation` l'envoie à `recupererSituationChantier` et remplace le bloc « Evolution temporelle » (l.64-93) par `DerniereEvolutionBloc`. L'année du jalon sélectionné n'y apparaît plus.
- [ ] **Étape 2 :** `useInfobulle` de `SectionAvancementChantier` ajoute `explicationDerniereEvolution(jalonParDefaut)` après le contenu de pondération choisi. `infobulles.tsx` ne change pas pour ces trois contenus.
- [ ] **Étape 3 :** `pnpm exec tsc --noEmit -p .` limité aux erreurs de ces fichiers (les autres tâches ont pu en laisser ailleurs). Attendu : aucune erreur dans ces fichiers.

### Task 9: rapport détaillé

**Fichiers :**
- Modifier :
  - `src/shared/territoire/Territoire.interface.ts` (l.147-152) ;
  - `src/client/components/PageRapportDétaillé/Chantier/RapportDétailléChantier.tsx` (l.59-66) ;
  - `src/client/components/PageChantier/AvancementChantier/AvancementChantier.tsx` (l.252-343) ;
  - `src/client/constants/infobulles.tsx` (l.183-210).

**Interfaces :**
- `DonneesComparaisonDuTauxDAvancementType` = `{ ppgEcartMedian, derniereEvolution: DerniereEvolution }`.
- `comparaisonDeLAvancementRegDep` et `comparaisonDeLAvancementNat` deviennent des fonctions `(jalonParDefaut: number) => JSX.Element`. Leur paragraphe sur la tendance est remplacé par `explicationDerniereEvolution(jalonParDefaut)`, et le paragraphe sur l'écart de `RegDep` est gardé.

- [ ] **Étape 1 :** `RapportDétailléChantier` passe `chantier.derniereEvolution`. `AvancementChantier` remplace la partie évolution (l.306-342) par `DerniereEvolutionBloc`, et appelle les infobulles avec `derniereEvolution.jalon`.
- [ ] **Étape 2 :** le titre l.264 devient `` `Données de comparaison de l'avancement ${jalon}` `` (jalon sélectionné). Les « 2026 » en dur des l.310 et 316 disparaissent avec l'ancien bloc.
- [ ] **Étape 3 :** `tsc`, limité à ces fichiers. Attendu : aucune erreur.

### Task 10: tableaux de l'accueil et du rapport, tuile mobile

**Fichiers :**
- Créer : `src/client/components/PageAccueil/PageChantiers/TableauChantiers/Tendance/CelluleDerniereEvolution.tsx`
- Modifier :
  - `useTableauChantiers.tsx` (l.189-209) et `libellesTriChantiers.ts` (l.9 : « Dernière évolution ») ;
  - `src/client/components/PageRapportDétaillé/VueDEnsemble/RapportDétailléTableauChantiers/useRapportDétailléTableauChantiers.tsx` (l.68-80) ;
  - `Tuile/Chantier/TableauChantiersTuileChantier.tsx` (l.32, 47-52) ;
  - `src/client/constants/infobulles.tsx` (l.130-134).
- Supprimer : `src/client/components/_commons/PictoTendance/PictoTendance.tsx`, si la tuile était son seul utilisateur.

**Interfaces :**
- Consomme : `ChantierVueDEnsemble.derniereEvolution` (tâche 5), `jalonParDefaut` de `usePageAccueilContext()`.
- Produit :
  - `CelluleDerniereEvolution: FC<{ derniereEvolution: DerniereEvolution; estArchive: boolean }>` :
    - si `tendance` est `null` : un tiret gris et `<span className="sr-only">Non calculable</span>` ;
    - sinon : `BadgeTendance` dans le déclencheur de `src/client/components/shared/Tooltip.tsx`. Le contenu de l'infobulle tient sur deux lignes : « {précédent}% ({MM/yyyy}) → {actuel}% ({MM/yyyy}) », puis la note.
  - `listeDesChantiersHeaderTendance` devient `(jalonParDefaut: number) => explicationDerniereEvolution(jalonParDefaut)`.

- [ ] **Étape 1 : colonnes des tableaux.**
  - `useTableauChantiers` : l'en-tête devient « Dernière évolution » avec son infobulle, et la cellule devient `CelluleDerniereEvolution`. On garde `id: "tendance"`, que le tri par URL utilise.
  - Le tableau du rapport fait la même chose (en-tête texte « Dernière évolution », sans infobulle, comme aujourd'hui).
- [ ] **Étape 2 : tuile mobile.**
  - Retirer la colonne `PictoTendance` de la grille (l.32 : trois colonnes).
  - Ajouter sous la grille, comme sur le canevas, une ligne « Dernière évolution » avec `BadgeTendance` à droite, puis la phrase « {précédent}% en {MM/yyyy} → {actuel}% en {MM/yyyy} (taux {jalon}) ».
  - Si `tendance` est `null`, afficher « Non calculable » à la place du badge, sans phrase.
- [ ] **Étape 3 :** `tsc`, limité à ces fichiers. Attendu : aucune erreur.

### Task 11: vérification d'ensemble

- [ ] **Étape 1 : lecteurs restants.** Lancer `git grep -n -E "taux_avancement_mandat_valeur_precedente|date_taux_avancement_mandat_valeur_precedente|tendance_int_index|avancementPrecedent|dateTauxAvancementMandatValeurPrecedente|ppgTendanceChantier|Evolution temporelle|EVOLUTION TEMPORELLE" -- apps/pilote-ppg apps/pilote-ppg-data-management/models/exposition`.
  - Attendu :
    - `apps/pilote-ppg` : seulement les anciennes migrations et `docs/` ;
    - `apps/pilote-ppg-data-management/models/exposition` : seulement `chantier_territoire.sql`, laissé à la PR 12.
  - Puis `git grep -n "chantier_territoire\b.*tendance\|ct\.tendance" -- apps/pilote-ppg/src apps/pilote-ppg/scripts`. Attendu : aucun lecteur SQL brut de `chantier_territoire.tendance`.
- [ ] **Étape 2 : fuseau horaire.** Lancer `git grep -n "formaterDate" -- src/client/components/_commons/DerniereEvolution src/client/components/PageAccueil/PageChantiers/TableauChantiers src/client/components/PageChantier`. Attendu : aucun usage pour les dates de la dernière évolution.
- [ ] **Étape 3 : seeds d'evals.** Corriger les fichiers d'`evals/` que `tsc` signale : fixtures qui posent une tendance sur `chantierTerritoire`, à déplacer sur la ligne jalon. Lancer leurs tests unitaires, sans `pnpm eval`.
- [ ] **Étape 4 :** avec le `DATABASE_URL` de `pilote_test_pr14`, lancer `pnpm lint`, `pnpm test:server` et `pnpm test:client`. Attendu : vert. Seul échec toléré, déjà présent : `MinistèreSQLRepository` (`ministere_pkey`).
- [ ] **Étape 5 : à demander à Triko.**
  - L'e2e : `pnpm test:e2e --reporter=list`. Échec déjà présent : `gardes-panel-admin.spec.ts:82`.
  - Une vérification visuelle, qui écrit sur la démo (accord à demander à chaque fois) : `prisma migrate deploy` sur `pilote_demo`, puis run dbt `staging + exposition` (mode horaire) sur cette base. On vérifie ensuite :
    - la page chantier aux jalons 2024 et 2026 ;
    - le rapport détaillé ;
    - l'accueil, sur ordinateur et sur mobile ;
    - un chantier archivé (badge gris) ;
    - un chantier « Non calculable ».
- [ ] **Étape 6 : nettoyage.** `docker exec postgres-pilote-test dropdb -U postgres pilote_test_pr14`, `docker exec postgres-pilote-test dropdb -U postgres pilote_dbt_pr14`, et supprimer le lien `dbt_packages` du worktree.

### Task 12: commits et PR, sur demande de Triko

- [ ] **Étape 1 :** demander le ticket Jira (scope des commits et titre de PR).
- [ ] **Étape 2 : commits proposés.**
  1. `feat(data-management): tendance par jalon dans chantier_territoire_jalon` (tâches 1 et 2) ;
  2. `feat(ppg): tendance lue sur le jalon par défaut et affichée en dernière évolution` (tâches 3 à 11). Un seul commit, parce que le schéma sans ses lecteurs ne passe pas le lint.
- [ ] **Étape 3 : PR** en français sur la branche de la PR 11 (#2864, empilée), titre terminé par le ticket. Description :
  - un résumé avec le lien vers le canevas ;
  - une section **déploiement** :
    - déployer loin de :00 ;
    - lancer le run dbt à la main juste après le déploiement ;
    - un run qui tomberait entre la migration et le redéploiement de dbt échoue, et le suivant passe ;
    - jusqu'au premier run réussi, tout s'affiche « Non calculable ».
  - une requête de contrôle à lancer en prod **avant** le déploiement. Attendu : aucune ligne, sinon le `DROP COLUMN` échoue (P3009).
    ```sql
    SELECT DISTINCT v.relname
    FROM pg_depend d
    JOIN pg_rewrite r ON r.oid = d.objid
    JOIN pg_class v ON v.oid = r.ev_class
    JOIN pg_attribute a ON a.attrelid = d.refobjid AND a.attnum = d.refobjsubid
    WHERE d.refobjid = 'public.chantier_territoire'::regclass
      AND a.attname IN ('tendance', 'tendance_int_index', 'taux_avancement_mandat_valeur_precedente', 'date_taux_avancement_mandat_valeur_precedente');
    ```
  - **l'avertissement à l'équipe copilot** (spec, section « Description de la PR ») ;
  - la fin de description d'usage du dépôt.

---

### Révision du 2026-12-08 : `chantier_territoire.sql` change dans cette PR

Décision de Triko : les colonnes que la migration supprime sortent du dbt dans la même PR, et non plus dans la PR 12 (#2871, fermée) ni dans #2882. Les points « le modèle `chantier_territoire.sql` ne change pas » et « laissé à la PR 12 » ci-dessus ne valent plus.

- `chantier_territoire.sql` : retrait de `tendance`, `tendance_int_index`, `taux_avancement_mandat_valeur_precedente` et sa date, des CTE `ta_ch_today` et `ta_ch_prev_month` et de leurs jointures. Le code est celui de #2871 pour ce modèle ;
- `models/df3/schema.yml` : `compute_ta_ch`, `tag_ch`, `valid_on`, `get_max_date_vaca_ch` et `get_vcg` n'alimentent plus, côté appli, que `possede_taux_avancement_*` de `chantier_identite` (textes de #2871) ;
- commentaire de la migration : le dbt ne produit plus ces colonnes ;
- déploiement : l'appli, puis le datajob, dans la même heure et loin de :00, puis le run dbt à la main.

Vérification : `dbt parse` et `sqlfluff lint` du modèle ; SQL compilé identique à la version finale de #2882, comparée à l'ancienne sur `pilote_demo` en lecture seule (20 280 lignes, 0 écart sur les colonnes gardées).

