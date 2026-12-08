# Taux de progression à la baisse, PR 1 (PIL-2090) : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** l'API calcule le taux de progression d'un indicateur à la baisse à partir de la première valeur de l'individu, et renvoie cette valeur initiale avec chaque taux.

**Architecture:** la règle pure `resolveTauxProgression` reçoit la valeur initiale de chaque individu et applique la formule à la baisse. Le chargement des séries sait rendre le premier point en plus des N derniers, par la même requête SQL. Le pipeline `computeTauxProgressionPoints` ne demande ce premier point que pour un indicateur à la baisse.

**Tech Stack:** Hono, Prisma 7 (requêtes SQL typées), neverthrow, zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-taux-progression-baisse-design.md`

> **Note du 2026-12-07.** Le chargement de la valeur initiale a changé à la relecture : un chargeur à part (`loadFirstPoints`, requête `getPremieresValeursTronqueesForIndividus`) lancé en parallèle, au lieu de l'option `withFirstPoint` de la même requête. Les tâches ci-dessous décrivent la première version ; la spec décrit celle qui est livrée.

## Global Constraints

- Branche `feat/PIL-2090-taux-baisse`, ouverte depuis `dev`. Ce plan couvre la PR 1. Les collections (PIL-2091) et l'assistant (PIL-2092) ont leur propre PR, empilée.
- Formule à la baisse : `(VA − VA initiale) / (VC − VA initiale) × 100`, bornée entre 0 et 100, tronquée à 2 décimales vers le bas.
- `tauxProgression` vaut `null` si la cible est supérieure ou égale à la valeur initiale. Une cible à 0 est autorisée.
- La valeur initiale est le premier point de la série lue au découpage demandé, même partiel pour un individu agrégé. Elle ne dépend pas de `dateDebut` ni de `dateFin`.
- Champs ajoutés au contrat : `valeurInitiale: number | null` et `dateValeurInitiale: string | null`, à `null` pour un indicateur à la hausse.
- Le calcul et les requêtes des indicateurs à la hausse ne changent pas : le premier point n'est chargé que pour `BAISSE`.
- Dans cette PR, `resolveCollectionTauxProgression` et les textes de l'assistant ne changent pas.
- Conventions de l'API : paramètres en objet nommé, technique en anglais et métier en français, pas de ternaire imbriqué, tests d'intégration en `describe.concurrent` + `integrationTest`, données par `fixtures` et ids de test.
- Après toute modification d'un fichier de `prisma/sql/` : `pnpm -F @pilote/kpilote-api prisma:generate`.
- Ne pas commiter ni ouvrir de PR sans demande explicite. Titre prévu : `feat(kpilote-api): taux de progression d'un indicateur à la baisse (PIL-2090)`.

## Review Focus

1. **Valeur antérieure saisie après coup** : la référence suit la date des valeurs, pas leur ordre de saisie. → Tâche 3, test « l'ajout d'une valeur antérieure change la référence ».
2. **Première date partielle d'un individu agrégé** : la référence est la première valeur de la série, même si un seul enfant est renseigné. → Tâche 2, test « premier point d'un agrégat partiel ».
3. **Deux niveaux d'agrégation avec `lastPointCount: 1`** : le premier point du grand-parent a besoin du premier point de ses enfants agrégés. → Tâche 2, test « premier point sur deux niveaux ».
4. **Cible égale ou supérieure à la référence, et objectifs successifs** : `null` point par point, selon la cible applicable. → Tâche 1.
5. **Références nulles ou négatives** (référence à 0 et cible négative) : la formule reste juste, sans division par zéro. → Tâche 1.

---

### Task 1 : la règle à la baisse dans `resolveTauxProgression`

**Files:**
- Modify: `apps/kpilote-api/src/valeurAvancement/resolveTauxProgression.ts`
- Create: `apps/kpilote-api/src/valeurAvancement/resolveTauxProgression.test.ts`

**Interfaces:**
- Produces :
  ```ts
  export type ValeurInitiale = { valeur: Decimal; date: Bucket }

  export type TauxProgressionPoint = {
    individuId: string
    individuPublicId: string
    date: Bucket
    valeur: Decimal
    valeurCible: Decimal
    dateCible: Bucket
    tauxProgression: number | null
    // null pour un indicateur à la hausse : son taux ne s'appuie pas dessus.
    valeurInitiale: Decimal | null
    dateValeurInitiale: Bucket | null
  }

  export const resolveTauxProgression = (params: {
    valeurs: ReadonlyArray<ValeurBrute>
    objectifsByIndividu: Map<string, ReadonlyArray<ObjectifBrut>>
    sensSouhaite: SensSouhaite
    // Par `individuId`. Lue seulement pour `BAISSE`.
    valeurInitialeByIndividu: ReadonlyMap<string, ValeurInitiale>
  }): TauxProgressionPoint[]
  ```

- [ ] **Step 1 : écrire les tests de la règle**

Fichier de tests unitaires, sans base. Un helper local construit une valeur et un objectif à partir de nombres. Cas, un `it` chacun :

| Sens | Valeur initiale | Valeur | Cible | Taux attendu |
| --- | --- | --- | --- | --- |
| BAISSE | 100 | 60 | 0 | 40 |
| BAISSE | 120 | 60 | 0 | 50 |
| BAISSE | 100 | 100 | 0 | 0 (première valeur) |
| BAISSE | 100 | 130 | 0 | 0 (au-dessus de la référence) |
| BAISSE | 100 | 10 | 20 | 100 (sous la cible) |
| BAISSE | 3 | 2 | 0 | 33.33 (tronqué, pas 33.34) |
| BAISSE | 100 | 20.001 | 20 | 99.99 (jamais 100 avant la cible) |
| BAISSE | 100 | 60 | 100 | null (cible égale à la référence) |
| BAISSE | 100 | 60 | 120 | null (cible au-dessus) |
| BAISSE | 0 | -5 | -10 | 50 (référence à 0, cible négative) |
| HAUSSE | 100 (fournie) | 50 | 200 | 25, `valeurInitiale` et `dateValeurInitiale` à null |
| HAUSSE | - | 50 | 0 | null (inchangé) |

Deux cas de plus :
- BAISSE, deux objectifs successifs (cible 50 jusqu'en juin, cible 150 ensuite) avec une référence de 100 : le point de mars a un taux, le point de septembre vaut `null`.
- BAISSE : chaque point porte `valeurInitiale` (100) et `dateValeurInitiale` (le bucket de la référence).

- [ ] **Step 2 : lancer les tests et les voir échouer**

Run : `pnpm -F @pilote/kpilote-api exec vitest run src/valeurAvancement/resolveTauxProgression.test.ts`
Expected : FAIL (paramètre `valeurInitialeByIndividu` et champs `valeurInitiale` inconnus, taux `null` à la baisse).

- [ ] **Step 3 : écrire la règle**

`computeTaux` devient la règle à la hausse, sans changement de comportement. Une fonction sœur porte la règle à la baisse : `null` si la cible est supérieure ou égale à la valeur initiale, sinon le rapport borné par `Decimal.max(0, …)` et `Decimal.min(CENT, …)`, tronqué par `toDecimalPlaces(2, Decimal.ROUND_DOWN)`. Une fonction à retours anticipés choisit la règle selon le sens. Le commentaire « Pas de taux pour un indicateur à la baisse » disparaît.

- [ ] **Step 4 : lancer les tests et les voir passer**

Run : la même commande.
Expected : PASS.

### Task 2 : charger le premier point d'une série

**Files:**
- Modify: `apps/kpilote-api/prisma/sql/getValeursTronqueesForIndividus.sql`
- Modify: `apps/kpilote-api/src/valeurAvancement/loadResolveSerieContext.ts`
- Modify: `apps/kpilote-api/src/valeurAvancement/loadResolveSerieContext.test.ts`

**Interfaces:**
- Produces :
  ```ts
  export type SerieContext = {
    serieOf: (individu: IndividuRef) => ReadonlyArray<PointInterne>
    // Premier point de la série complète. null sans valeur, ou quand il n'a pas
    // été chargé (`lastPointCount` fixé sans `withFirstPoint`).
    firstPointOf: (individu: IndividuRef) => PointInterne | null
    allNodes: Map<string, IndividuRef>
  }

  loadResolveSerieContext(params: {
    indicateurId: string
    individusCibles: ReadonlyArray<IndividuRef>
    dateTrunc: DateTrunc
    selection?: Selection
    lastPointCount?: number | null
    // Garde aussi le premier bucket de chaque cellule. Sans effet si `lastPointCount` est null.
    withFirstPoint?: boolean
  }): Promise<SerieContext>
  ```
- La requête SQL gagne un sixième paramètre, `$6:withFirstPoint` (booléen).

- [ ] **Step 1 : écrire les tests du chargement**

Dans `loadResolveSerieContext.test.ts`, étendre le helper `resolveSeries` pour passer `withFirstPoint` et rendre aussi `firstPointOf`. Nouveaux tests d'intégration :

- individu saisi, valeurs en janvier (10), février (20), mars (30), `lastPointCount: 1`, `withFirstPoint: true` : `serieOf` rend le seul point de mars, `firstPointOf` rend janvier (10).
- **premier point d'un agrégat partiel** (exemple de la story) : région en somme, département A à 100 (janvier), 80 (juin), 60 (septembre), département B à 120 (juin), 100 (septembre), `lastPointCount: 1`, `withFirstPoint: true` : `firstPointOf(région)` rend janvier (100), `serieOf(région)` rend septembre (160).
- **premier point sur deux niveaux** : trois référentiels agrégés en somme (national, régions, départements), deux régions dont une seule a un département renseigné en janvier, `lastPointCount: 1`, `withFirstPoint: true` : `firstPointOf(national)` rend janvier avec la valeur de ce seul département.
- indicateur à un axe, deux modalités dont la première saisie date de janvier et la seconde de mars, `lastPointCount: 1`, `withFirstPoint: true` : `firstPointOf` de l'individu sur « Tous » rend janvier.
- individu à une seule valeur : `firstPointOf` et `serieOf` rendent le même point.
- `lastPointCount: 1` sans `withFirstPoint` : `firstPointOf` rend `null`.
- `lastPointCount: null` : `firstPointOf` rend le premier point de `serieOf`, sans `withFirstPoint`.

Mettre à jour l'appel direct de `getValeursTronqueesForIndividus` du test existant (sixième argument à `false`) et y ajouter un cas : `lastPointCount` à 1 et `withFirstPoint` à `true` rendent le premier et le dernier bucket de la cellule, sans doublon quand ils se confondent.

- [ ] **Step 2 : lancer les tests et les voir échouer**

Run : `pnpm -F @pilote/kpilote-api exec vitest run src/valeurAvancement/loadResolveSerieContext.test.ts`
Expected : FAIL (option et accesseur inconnus).

- [ ] **Step 3 : étendre la requête SQL et régénérer**

Dans `rangees`, un second `row_number()` trié par `debut_bucket ASC`. Le filtre final devient : tout l'historique si `$5` est null, sinon les `$5` derniers buckets, plus le premier quand `$6` est vrai. Mettre à jour l'en-tête de la requête. Puis :

Run : `pnpm -F @pilote/kpilote-api prisma:generate`
Expected : le client typé accepte six paramètres.

- [ ] **Step 4 : étendre le chargement**

`Resolution` porte `withFirstPoint`. Une série résolue à partir de saisies partielles n'est juste qu'à ses extrémités : en interne, on garde son premier point et ses N derniers, sans doublon quand la série a au plus N + 1 points. C'est cette série que le moteur relit pour calculer un parent. `serieOf` continue de rendre les N derniers points (`keepLastPoints`), `firstPointOf` rend le premier quand il est juste (`withFirstPoint`, ou `lastPointCount` à null).

- [ ] **Step 5 : lancer les tests et les voir passer**

Run : la commande du step 2.
Expected : PASS, y compris les tests existants de `keepLastPoints`.

### Task 3 : pipeline, lectures et contrat

**Files:**
- Modify: `apps/kpilote-api/src/valeurAvancement/computeTauxProgressionPoints.ts`
- Modify: `apps/kpilote-api/src/valeurAvancement/queries/listTauxProgressionForIndicateur.ts` et son test
- Modify: `apps/kpilote-api/src/valeurAvancement/queries/listDerniersTauxProgression.ts` et son test
- Modify: `apps/kpilote-api/src/assistant/tools/getSyntheseIndicateur.ts` et son test
- Modify: `apps/kpilote-api/src/collection/queries/getCollectionTauxProgression.test.ts`, `apps/kpilote-api/src/assistant/tools/getSyntheseCollection.test.ts` (attendus des contributions à la baisse)
- Modify: `packages/kpilote-shared/src/tauxProgression.ts`, `packages/kpilote-shared/src/valeurAvancement.ts`
- Modify: `apps/kpilote-api/src/valeurAvancement/routes.ts` (descriptions)

**Interfaces:**
- Consumes : `ValeurInitiale`, `resolveTauxProgression` (tâche 1) ; `withFirstPoint`, `firstPointOf` (tâche 2).
- Produces :
  ```ts
  buildTauxProgressionPoints(params: {
    individusCibles: ReadonlyArray<IndividuRef>
    serieOf: (individu: IndividuRef) => ReadonlyArray<PointInterne>
    firstPointOf: (individu: IndividuRef) => PointInterne | null
    objectifCtx: ResolveObjectifContext
    sensSouhaite: SensSouhaite
  }): TauxProgressionPoint[]
  ```
  `computeTauxProgressionPoints` garde sa signature.
- Schémas : `valeurInitiale: z.number().nullable()` et `dateValeurInitiale: dateSchema.nullable()` sur `tauxProgressionPointApiModelSchema` et `dernierTauxProgressionApiModelSchema`.

- [ ] **Step 1 : écrire les tests des lectures**

`listTauxProgressionForIndicateur.test.ts` :
- le test « renvoie un taux null mais garde valeur et cible pour un indicateur à la baisse » devient « calcule le taux d'un indicateur à la baisse depuis sa première valeur » : valeurs de 100 (janvier) et 60 (juin), cible 0 → deux points, taux 0 puis 40, `valeurInitiale: 100` et `dateValeurInitiale: '2024-01-01'` sur les deux.
- **l'ajout d'une valeur antérieure change la référence** : mêmes données, puis une valeur de 120 datée de décembre 2023 créée en dernier → le point de juin passe à 50, `valeurInitiale: 120`.
- la suppression de la première valeur ramène la référence à la suivante.
- `dateDebut` postérieure à la première valeur : la référence reste la première valeur.
- cible supérieure à la référence : `tauxProgression: null`, valeur, cible et valeur initiale renvoyées.
- un indicateur à la hausse renvoie `valeurInitiale: null` et `dateValeurInitiale: null` (compléter les attendus existants).

`listDerniersTauxProgression.test.ts` :
- indicateur à la baisse, valeurs de 100 (janvier) et 60 (juin), cible 0 → `tauxProgression: 40`, `valeurInitiale: 100`, `dateValeurInitiale: '2024-01-01'`.
- indicateur à la baisse à une seule valeur → `tauxProgression: 0`.
- compléter les attendus existants avec les deux champs à `null`.

`getSyntheseIndicateur.test.ts` : le cas à la baisse attend le taux calculé.

Tests des collections : la contribution d'un indicateur à la baisse porte son taux ; le taux de la collection et sa raison ne changent pas.

- [ ] **Step 2 : lancer les tests et les voir échouer**

Run : `pnpm -F @pilote/kpilote-api exec vitest run src/valeurAvancement/queries src/assistant/tools/getSyntheseIndicateur.test.ts src/collection`
Expected : FAIL sur les nouveaux attendus.

- [ ] **Step 3 : brancher le pipeline**

`computeTauxProgressionPoints` passe `withFirstPoint: sensSouhaite === 'BAISSE'` à `loadResolveSerieContext` et transmet `firstPointOf`. `buildTauxProgressionPoints` construit `valeurInitialeByIndividu` à partir de `firstPointOf` (valeur et bucket du point).

- [ ] **Step 4 : brancher les lectures et le contrat**

Les deux queries renvoient `valeurInitiale` et `dateValeurInitiale` (`formatBucket`). Dans `getSyntheseIndicateur`, `readSeries` reçoit le sens et demande le premier point pour `BAISSE` ; la sortie de l'outil ne change pas. Descriptions des schémas et des routes : la formule à la baisse, le cas `null` (cible supérieure ou égale à la valeur initiale), et la fin du « null si l'indicateur est à la baisse ».

- [ ] **Step 5 : lancer les tests et les voir passer**

Run : la commande du step 2.
Expected : PASS.

### Task 4 : documentation, seed et vérification d'ensemble

**Files:**
- Modify: `apps/kpilote-api/docs/architecture/taux-progression.md`
- Modify si besoin : `apps/kpilote-api/prisma/seed.ts` ou `prisma/seedData/`

- [ ] **Step 1 : mettre à jour la doc d'architecture**

Section « Indicateurs à la baisse » : la formule, la valeur initiale (premier point de la série, même partiel), le cas `null`, le chargement du premier point, les deux champs du contrat. Corriger le tableau des cas limites, le bloc de réponse, l'algorithme et les deux schémas (ASCII et Mermaid) qui disent « sensSouhaite = BAISSE → null ».

- [ ] **Step 2 : vérifier le seed**

Pour IND-001, IND-004, IND-023 et IND-033, lire dans le seed la première valeur et la cible de l'individu de recette. Si une cible est au-dessus de la première valeur, ajuster le seed pour que la recette montre un taux.

Constat : seuls IND-001 et IND-004 avaient des objectifs, presque tous au-dessus de leur première valeur (pas de taux, ou 0 %). IND-023, dont la série descend, reçoit des objectifs (`INDICATEURS_OBJECTIFS`) : 63 départements sur 101 ont un taux intermédiaire, 29 sont à 100 %, 9 n'ont pas de taux.

- [ ] **Step 3 : vérifier l'ensemble**

Run : `pnpm -F @pilote/kpilote-api exec prettier --write <fichiers modifiés>`, puis `pnpm -F @pilote/kpilote-api lint`, `pnpm -F @pilote/kpilote-shared lint`, `pnpm -F @pilote/kpilote-webapp lint`, `pnpm -F @pilote/kpilote-api test`, `pnpm -F @pilote/kpilote-webapp test`.
Expected : lint sans erreur, tests verts.

- [ ] **Step 4 : mesurer la lecture par lot**

Sur la base locale, comparer la durée de `getValeursTronqueesForIndividus` pour un indicateur à la baisse du seed, sur tous ses individus, avec `withFirstPoint` à `false` puis à `true` (`EXPLAIN ANALYZE`). Reporter les deux durées dans la description de la PR.
