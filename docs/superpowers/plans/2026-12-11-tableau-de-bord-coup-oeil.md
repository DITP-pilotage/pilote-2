# Bloc « En un coup d'œil » : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** compteurs de confiance, d'évolutions défavorables et de cibles manquantes au-dessus de « Mes indicateurs », chacun filtrant la liste.

**Architecture:** l'API calcule la situation de chaque indicateur lisible du périmètre en réutilisant les cœurs des trois lectures par lot ; une route rend les compteurs, `GET /indicateurs` accepte les filtres. Le comptage et le filtrage sont des fonctions pures de `kpilote-shared`. La webapp porte les filtres dans l'URL et affiche le bloc.

**Tech Stack:** Hono + zod-openapi, Prisma 7, neverthrow, Vitest ; React 19, TanStack Router/Query, Tailwind ; zod dans kpilote-shared.

**Spec:** `docs/superpowers/specs/2026-12-11-tableau-de-bord-coup-oeil-design.md`

## Global Constraints

- Règles `.claude/rules/kpilote-*.md` : identifiants techniques en anglais, termes métier en français (`confiance`, `alerte`, `situation`, `cible`), pas d'accents dans les identifiants ni les chemins.
- Textes de l'UI, commentaires, commits en français ; aucun commentaire superflu.
- Une PR par ticket, empilées : `feat/PIL-2156-situation-api` (base `dev`) → `feat/PIL-2157-bloc-confiance` → `feat/PIL-2007-evolution-defavorable` → `feat/PIL-2008-cible-manquante`.
- Avant chaque commit : `pnpm -F <projet> lint` sur chaque projet touché ; tests API lancés (`pnpm -F @pilote/kpilote-api test <fichier>`).
- Performance : compteurs et page filtrée < 500 ms en local avec l'utilisateur du seed qui a le plus d'indicateurs attribués ; mesures dans la description de chaque PR.
- Seuls les indicateurs lisibles (individu lu par `resolveIndividusCibles`) sont comptés ; avec un filtre actif, les non lisibles sortent de la liste.
- Une évolution se lit sur l'écart **tel qu'il s'affiche** (arrondi d'`Intl.NumberFormat('fr-FR', { signDisplay: 'exceptZero' })`) : un écart écrit « 0 » est stable, pas défavorable.

## Review Focus

- **Écart minuscule** (8,0001 → 8,0002 à la baisse) : arrondi à 0 à l'affichage, la carte dit « stable » ; le compteur ne doit pas le compter. Test dans la tâche 5.
- **Sélection qui ne concerne aucun indicateur** : `total` à 0, tous les compteurs à 0, liste filtrée vide (pas d'erreur). Test dans la tâche 2.
- **Filtre dont le compteur tombe à 0 après un changement de périmètre** : la pastille active reste cliquable pour la retirer ; la liste est vide avec un message, pas l'état « aucun accès ». Tâche 4.
- **Curseur de pagination périmé** après un changement de filtre : remis à zéro par la webapp. Tâche 4.
- **Indicateur avec objectif à 0** : cible renseignée, pas compté. Test dans la tâche 6.

---

## PR 1 — PIL-2156 : situation, compteurs de confiance, filtre `confiances`

### Task 1: Comptage et filtrage purs dans kpilote-shared

**Files:**
- Create: `packages/kpilote-shared/src/situation.ts`, `packages/kpilote-shared/src/situation.test.ts`
- Modify: `packages/kpilote-shared/package.json` (export `./situation` si les exports sont listés un par un)

**Interfaces — Produces:**
```ts
export const CONFIANCE_NON_RENSEIGNEE = 'NON_RENSEIGNE'
export const confianceSituationSchema = z.enum([...IndiceConfiance, 'NON_RENSEIGNE'])
export type ConfianceSituation = z.infer<typeof confianceSituationSchema>
export type IndicateurSituation = { confiance: ConfianceSituation }   // PR 3 et 4 ajoutent les alertes
export type SituationFilters = { confiances: ReadonlyArray<ConfianceSituation> }
export const matchesSituationFilters: (situation: IndicateurSituation, filters: SituationFilters) => boolean
export type SituationCounts = { total: number; confiances: Record<ConfianceSituation, number> }
export const countSituations: (situations: ReadonlyArray<IndicateurSituation>, filters: SituationFilters) => SituationCounts
```

- [ ] **Step 1: tests** (`describe.concurrent('situation')`) :
  - `matchesSituationFilters` : filtres vides → vrai ; `confiances: ['OBJECTIF_COMPROMIS', 'NON_RENSEIGNE']` retient l'un ou l'autre, rejette `OBJECTIF_SECURISE`.
  - `countSituations` : les cinq clés présentes, zéro compris ; `total` = nombre de situations sans filtre ; avec `confiances: ['OBJECTIF_COMPROMIS']` la répartition **ne change pas** (décision 3 : la répartition ignore les confiances sélectionnées).
- [ ] **Step 2:** `pnpm -F @pilote/kpilote-shared test situation` → FAIL.
- [ ] **Step 3:** implémenter. `countSituations` filtre d'abord par les filtres **hors confiance** (aucun en PR 1), puis compte par confiance.
- [ ] **Step 4:** test → PASS ; `pnpm -F @pilote/kpilote-shared lint`.

### Task 2: Situation côté API, route des compteurs, filtre de liste

**Files:**
- Create: `apps/kpilote-api/src/indicateur/buildIndicateursWhere.ts` (extrait de `listIndicateurs.ts`)
- Create: `apps/kpilote-api/src/indicateur/loadIndicateurSituations.ts`
- Create: `apps/kpilote-api/src/indicateur/queries/countIndicateurSituations.ts` + `.test.ts`
- Modify: `apps/kpilote-api/src/niveauConfiance/queries/listDerniersNiveauxConfiance.ts` (extraire le cœur)
- Create: `apps/kpilote-api/src/niveauConfiance/loadDerniersNiveauxConfiance.ts`
- Modify: `apps/kpilote-api/src/indicateur/queries/listIndicateurs.ts` + `.test.ts`, `apps/kpilote-api/src/indicateur/routes.ts` + `routes.test.ts`
- Modify: `packages/kpilote-shared/src/indicateur.ts` (schémas de query et de réponse)
- Modify: `docs/taux-progression.md` (tableau des routes, « Quand on modifie »)

**Interfaces:**
- Consumes: Task 1.
- Produces:
```ts
// niveauConfiance/loadDerniersNiveauxConfiance.ts — cœur de la lecture par lot
loadDerniersNiveauxConfiance(lectures: ReadonlyArray<{ indicateurId: string; individuId: string }>): Promise<Map<string /*indicateurId*/, IndiceConfiance>>
// indicateur/buildIndicateursWhere.ts
buildIndicateursWhere(query: Pick<ListIndicateursQuery, 'recherche' | 'rechercheIdentifiant' | 'ids' | 'acces' | 'epingle'>): Prisma.IndicateurWhereInput   // permissions comprises
// indicateur/loadIndicateurSituations.ts
loadIndicateurSituations({ where, individus }: { where: Prisma.IndicateurWhereInput; individus: ReadonlyArray<string> | undefined }): Promise<Map<string /*id interne*/, IndicateurSituation>>   // seulement les lisibles
// kpilote-shared/indicateur.ts
situationFiltersQuerySchema = { confiances: csv de confianceSituationSchema, optionnel }
listIndicateursQuerySchema étendu de situationFiltersQuerySchema
countIndicateurSituationsQuerySchema = acces, individus, recherche, rechercheIdentifiant, ids + situationFiltersQuerySchema
indicateurSituationCountsApiModelSchema = { total, confiances }   // = SituationCounts
// route
GET /compteurs-indicateurs → countIndicateurSituations({ query }): ResultAsync<SituationCounts, never>
```

- [ ] **Step 1: tests de query** (`countIndicateurSituations.test.ts`, fixtures existantes de niveaux de confiance — voir `listDerniersNiveauxConfiance.test.ts`) :
  - deux indicateurs attribués, l'un avec un dernier niveau `OBJECTIF_COMPROMIS`, l'autre sans → `{ total: 2, confiances: { OBJECTIF_COMPROMIS: 1, NON_RENSEIGNE: 1, autres: 0 } }`.
  - le niveau lu est celui de l'individu lu : avec `individus: [deptB]`, le niveau posé sur `deptA` n'est pas compté.
  - un indicateur qu'aucun individu sélectionné ne concerne n'est pas compté (`total` l'exclut).
  - sélection qui ne concerne aucun indicateur → `total: 0`, tout à 0.
  - un indicateur public non attribué n'est pas compté avec `acces: 'attribue'`.
- [ ] **Step 2: tests de liste** (`listIndicateurs.test.ts`) :
  - `confiances: ['OBJECTIF_COMPROMIS']` → seul l'indicateur compromis, `total: 1`.
  - avec un filtre, un indicateur non lisible sort de la liste ; sans filtre, il reste (régression).
  - `total` de la liste filtrée égale la somme des compteurs des confiances sélectionnées.
- [ ] **Step 3:** `pnpm -F @pilote/kpilote-api test countIndicateurSituations listIndicateurs` → FAIL.
- [ ] **Step 4:** extraire `loadDerniersNiveauxConfiance` (la requête `getDerniersNiveauxConfiance` et le `keyBy`), `listDerniersNiveauxConfiance` l'appelle ; ses tests restent verts sans modification.
- [ ] **Step 5:** extraire `buildIndicateursWhere` de `listIndicateurs` (filtres + `withIndicateurReadPermission`).
- [ ] **Step 6:** `loadIndicateurSituations` : `findMany({ where, select: { id: true } })`, `resolveIndividusCibles`, `loadDerniersNiveauxConfiance`, une situation par indicateur lisible.
- [ ] **Step 7:** `countIndicateurSituations` : where → situations → `countSituations`. `listIndicateurs` : si un filtre de situation est présent, `where = { AND: [where, { id: { in: idsRetenus } }] }` avec `idsRetenus` = situations qui passent `matchesSituationFilters`, avant `buildSegments`.
- [ ] **Step 8:** route `GET /compteurs-indicateurs` dans `indicateur/routes.ts` (description OpenAPI : lisibles, recalcul croisé) ; description de `GET /indicateurs` complétée pour `confiances`. Test de route : 200 et forme de la réponse.
- [ ] **Step 9:** tests → PASS ; `pnpm -F @pilote/kpilote-api lint`, `pnpm -F @pilote/kpilote-shared lint`, suite API complète.
- [ ] **Step 10:** mesure sur le seed (logger `durationMs` dans `countIndicateurSituations` comme les lectures par lot), noter le chiffre.
- [ ] **Step 11:** `docs/taux-progression.md` : route des compteurs et filtre de liste dans le tableau des routes ; la situation comme consommateur des lectures par lot dans « Quand on modifie ».
- [ ] **Step 12:** commit, push, PR `feat(PIL-2156): …` sur `dev` ; ticket en Dev: initial.

## PR 2 — PIL-2157 : bloc et répartition des niveaux de confiance

### Task 3: Requête des compteurs et filtres dans l'URL

**Files:**
- Modify: `apps/kpilote-webapp/src/api/indicateurs.ts` (`fetchIndicateurSituationCounts`), `apps/kpilote-webapp/src/queries/indicateurs.ts` (`indicateurSituationCountsQueryOptions`)
- Modify: `apps/kpilote-webapp/src/routes/_authenticated/indicateurs/index.tsx`
- Create: `apps/kpilote-webapp/src/lib/situationFilters.ts` + `.test.ts`

**Interfaces — Produces:**
```ts
// lib/situationFilters.ts
readSituationFilters(search: { confiances?: string }): SituationFilters
toggleConfiance(filters: SituationFilters, confiance: ConfianceSituation): SituationFilters
writeSituationFilters(filters: SituationFilters): { confiances: string | undefined }
hasSituationFilter(filters: SituationFilters): boolean
```
- [ ] **Step 1:** tests de `situationFilters` : lecture d'un CSV inconnu ignorée, bascule ajoute puis retire, écriture vide → `undefined`.
- [ ] **Step 2:** FAIL → implémenter → PASS.
- [ ] **Step 3:** search de la route : `confiances: z.string().optional()` ; `toIndicateursQuery` y ajoute les filtres ; le loader précharge les compteurs (même sélection, mêmes filtres) ; les épinglés ne reçoivent pas les filtres.

### Task 4: Le bloc

**Files:**
- Create: `apps/kpilote-webapp/src/components/coup-oeil/CoupOeil.tsx`, `ConfianceRepartition.tsx`, `FiltresActifs.tsx`
- Modify: `apps/kpilote-webapp/src/routes/_authenticated/indicateurs/index.tsx`
- Éventuellement : un composant générique de barre empilée dans `packages/kpilote-ui` s'il n'en existe pas (nom neutre, sans métier).

- [ ] **Step 1:** `CoupOeil` : surtitre « En un coup d'œil · N indicateurs » (`pluralize`), grille 2fr/1fr/1fr qui passe en colonne sous `md`. En PR 2 seule la tuile de confiance existe ; la grille prévoit la place des alertes.
- [ ] **Step 2:** `ConfianceRepartition` : barre proportionnelle (`aria-hidden`), puis cinq boutons dans l'ordre `CATEGORIES_CONFIANCE`, `aria-pressed`, classes `couleurIndice(...).inactif` / `.actif`, gris `bg-surface-muted text-text-muted` pour Non renseigné, picto météo via `iconeMeteoIndice`. Compteur à 0 et non actif : `disabled`, atténué.
- [ ] **Step 3:** `FiltresActifs` : visible si `hasSituationFilter`, une étiquette par filtre (retire le sien) et « Tout effacer ».
- [ ] **Step 4:** navigation : chaque bascule fait `navigate({ search: (prev) => ({ ...prev, ...writeSituationFilters(next), cursor: undefined }) })` dans `startTransition`, comme la sélection.
- [ ] **Step 5:** titre de section : `count` = `data.total` sans filtre ; avec filtre, « N indicateurs sur M » (M = `total` des compteurs). Liste filtrée vide : `EmptyState` « Aucun indicateur ne correspond à ces filtres. » avec un bouton « Tout effacer », distinct de l'état « aucun accès ».
- [ ] **Step 6:** événements Matomo sur les bascules, selon `analyticsEvents.dashboard` (ajouter l'événement dans `kpilote-shared/analytics/events` en suivant les existants).
- [ ] **Step 7:** `pnpm -F @pilote/kpilote-webapp lint` et `test`, `pnpm -F @pilote/kpilote-ui lint` si touché ; démarrer les serveurs, donner à Jordan les URL de recette exactes.
- [ ] **Step 8:** commit, push, PR `feat(PIL-2157): …` sur la branche de PR 1.

## PR 3 — PIL-2007 : évolutions défavorables

### Task 5: Alerte « évolution défavorable » de bout en bout

**Files:**
- Modify: `packages/kpilote-shared/src/situation.ts` + test, `packages/kpilote-shared/src/interpretation.ts` (ajouter `displayedDifferenceSign`, partagé)
- Modify: `apps/kpilote-webapp/src/lib/format.ts` et `apps/kpilote-api/src/assistant/tools/rapport/format.ts` (utiliser le helper partagé au lieu de leur copie)
- Create: `apps/kpilote-api/src/valeurAvancement/loadDerniereValeur.ts` (cœur extrait de `listDernieresValeurs`)
- Modify: `loadIndicateurSituations.ts`, `countIndicateurSituations.test.ts`, `listIndicateurs.test.ts`, schémas shared, `CoupOeil.tsx`, `FiltresActifs.tsx`, `situationFilters.ts`
- Create: `apps/kpilote-webapp/src/components/coup-oeil/AlerteTuile.tsx`

**Interfaces — Produces:**
```ts
ALERTES_INDICATEUR = ['EVOLUTION_DEFAVORABLE'] as const   // PR 4 ajoute 'CIBLE_MANQUANTE'
IndicateurSituation = { confiance; evolutionDefavorable: boolean }
SituationFilters = { confiances; alertes: ReadonlyArray<AlerteIndicateur> }
SituationCounts = { total; confiances; alertes: Record<AlerteIndicateur, number> }
displayedDifferenceSign(value: number): -1 | 0 | 1   // kpilote-shared/interpretation
loadDerniereValeur({ indicateurId, individu }): Promise<{ derniere: Decimal; precedente: Decimal | null } | null>
```
- [ ] **Step 1: tests shared** : alertes combinées en « ou » ; confiances et alertes en « et » ; la répartition tient compte des alertes sélectionnées ; chaque compteur d'alerte tient compte des confiances sélectionnées mais pas des alertes sélectionnées. `displayedDifferenceSign(0.0001) === 0`, `(-0.8) === -1`.
- [ ] **Step 2: tests API** : hausse 10 → 8 compté ; baisse 8 → 10 compté ; 10 → 10 exclu ; une seule valeur exclu ; aucune valeur exclu ; baisse 8,0001 → 8,0002 exclu (affiché 0) ; filtre `alertes: ['EVOLUTION_DEFAVORABLE']` → liste = compteur.
- [ ] **Step 3:** FAIL → implémenter (`evolutionDefavorable = interpretDifference({ difference: displayedDifferenceSign(derniere - precedente), sensSouhaite }) === 'unfavorable'`) → PASS.
- [ ] **Step 4:** tuile « N évolutions défavorables » (aide : « Dernière valeur contre la précédente, selon le sens attendu »), état actif bordé de bleu avec « Filtre actif », `aria-pressed`, désactivée à 0 sauf si active ; étiquette dans `FiltresActifs`.
- [ ] **Step 5:** mesure de performance, lint et tests des trois projets, commit, PR `feat(PIL-2007): …` sur la branche de PR 2.

## PR 4 — PIL-2008 : cibles à renseigner

### Task 6: Alerte « cible manquante » de bout en bout

**Files:**
- Modify: mêmes fichiers que la tâche 5 ; `loadIndicateurSituations` charge `cibleAttendue` et appelle `computeLatestTauxProgression` (déjà exporté) pour les indicateurs à cible attendue seulement.

- [ ] **Step 1: tests API** : cible attendue sans objectif → compté ; cible attendue avec objectif à 0 → exclu ; cible non attendue sans objectif → exclu ; cible attendue, objectif saisi, aucune valeur → exclu (PIL-2139) ; filtre `alertes: ['CIBLE_MANQUANTE']` → liste = compteur ; deux alertes sélectionnées → l'une ou l'autre.
- [ ] **Step 2:** FAIL → implémenter (`cibleManquante = cibleAttendue && computeLatestTauxProgression(...) === null`) → PASS.
- [ ] **Step 3:** tuile « N cibles à renseigner » (aide : « Cible attendue, aucune cible saisie »), étiquette du filtre.
- [ ] **Step 4:** mesure de performance (la plus lourde : le taux), lint et tests, commit, PR `feat(PIL-2008): …` sur la branche de PR 3.
