# API publique chantier sur le jalon de bascule : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** la route `GET /api/open-api/chantier/{id}/donnees` lit ses trois taux sur le jalon de bascule, renvoie ce jalon et des taux en nombre ou `null`, et ne renvoie plus `taux_avancement_annuel`.

> **Révision du 2026-12-07** : `taux_avancement_annuel` n'est plus supprimé. Il est gardé en champ déprécié, qui reprend le taux de la maille (voir la spec). Les étapes ci-dessous décrivent la première version, qui le supprimait.

**Architecture :** la route calcule l'année de bascule et la passe à `RecupererDonneesChantierQuery`, qui la transmet à `PrismaChantierRepository.récupérerDonneesChantier` et l'écrit à la racine du contrat. Le repository ne charge que les jalons de cette année et lit les taux comme `recupererPourExports`.

**Tech Stack :** Next.js (routes `pages/api`), Prisma, Vitest (intégration sur base de test), Playwright (e2e).

**Spec :** `apps/pilote-ppg/docs/superpowers/specs/2026-12-02-api-chantier-jalon-bascule-design.md`

## Global Constraints

- Toutes les commandes se lancent depuis `apps/pilote-ppg` du worktree.
- Jalon : `getAnneeDateDeBascule(new Date(), configuration().dateBasculeAffichageValeursAnneePrecedente)`, réutilisé tel quel, sans helper partagé.
- Champ `jalon` : `jalon: number` en TypeScript, à la racine ; `type: integer`, `example: 2026` dans la doc (même nom et même type que la PR 5).
- Taux : `number | null`, sans formatage. Un taux de 0 reste 0.
- Ne pas toucher : colonnes mandat en base, dbt, schémas `DonneeIndicateurContrat` et `DonneeTerritoireIndicateurContrat`, `info.version` de la doc.
- Textes, commentaires et noms de tests en français.
- Prettier uniquement sur les fichiers modifiés : `pnpm exec prettier --write <fichiers>`.
- Pas de commit ni de PR sans demande explicite de l'utilisateur. Pas d'e2e sans son accord.
- Si `node_modules` manque dans `apps/pilote-ppg`, lancer `pnpm install` à la racine du worktree.

## Review Focus

1. Région parente ou `NAT-FR` non applicable pour le chantier : taux `null`, pas d'erreur 500 (test 4 de la tâche 1).
2. Un taux de 0 : rendu 0, pas `null` (test 1 de la tâche 1, taux national à 0).
3. Lecteur habilité au seul département : il reçoit quand même les taux de sa région et du national, comme aujourd'hui (test 1 de la tâche 1, lecture sur `["DEPT-01"]` seulement).
4. Aucun jalon pour l'année de bascule (début d'année, jalon pas encore créé) : taux `null` (test 3 de la tâche 1).
5. Taux mandat renseigné et différent du jalon : ignoré (test 1 de la tâche 1, mandat à 11, 22 et 33).

---

### Task 1 : lecture des taux sur le jalon, de la base à la route

**Files :**
- Modify : `src/server/chantiers/domain/ports/ChantierRepository.ts` (signature de `récupérerDonneesChantier`)
- Modify : `src/server/chantiers/domain/DonneeChantier.ts` (retrait de `tauxDAvancementAnnuel`)
- Modify : `src/server/chantiers/infrastructure/adapters/PrismaChantierRepository.ts` (`récupérerDonneesChantier` : include l.146-160, mapping l.337-391)
- Modify : `src/server/chantiers/app/contrats/DonneeChantierContrat.ts`
- Modify : `src/server/chantiers/infrastructure/queries/RecupererDonneesChantierQuery.ts`
- Modify : `src/pages/api/open-api/chantier/[chantierId]/donnees.ts`
- Test : `src/server/chantiers/__tests__/infrastructure/adapters/PrismaChantierRepository.integration.test.ts` (nouveau `describe("#récupérerDonneesChantier")`, après `#recupererPourExports`)

**Interfaces :**
- Produces :
  - `ChantierRepository.récupérerDonneesChantier(chantierId: string, territoireCodesLecture: string[], jalon: number): Promise<DonneeChantier[]>`
  - `DonneeChantierContrat` : `{ jalon: number; chantier_id: string; … }`, et dans chaque territoire `taux_avancement_dept`, `taux_avancement_region`, `taux_avancement_nat` : `number | null` (plus de `taux_avancement_annuel`)
  - `presenterEnDonneeChantierContrat(listeDonneesChantier: DonneeChantier[], utilisateurParId: Map<string, UtilisateurEnrichi>, jalon: number): DonneeChantierContrat`
  - `RecupererDonneesChantierQuery.handle(chantierId: string, listeTerritoireCodes: string[], jalon: number): Promise<DonneeChantierContrat | { message: string }>`

- [ ] **Step 1 : écrire les tests d'intégration qui échouent**

Quatre tests dans `describe("#récupérerDonneesChantier")`, avec les fixtures `fixtures.chantierIdentite`, `fixtures.chantierTerritoire` et `fixtures.chantierTerritoireJalon`, comme le test « … depuis les jalons de chaque niveau pour une maille DEPT » de `#recupererPourExports`. Le chantier a `ministeres: ["MINEDU"]`. Territoires : `NAT-FR` (NAT, `code_insee` FR, `zone_id` FRANCE), `REG-84` (REG, 84, R84), `DEPT-01` (DEPT, 01, D01), parent de `DEPT-01` dans le référentiel.

```ts
// 1. "doit lire les taux du département, de sa région et du national sur le jalon demandé"
// Given : les trois territoires applicables, taux_avancement_mandat 11 (NAT), 22 (REG), 33 (DEPT) ;
//         jalons 2026 : NAT 0, REG 65, DEPT 80 ; jalon 2025 : DEPT 10.
const result = await prismaChantierRepository.récupérerDonneesChantier(chantier.id, ["DEPT-01"], 2026);
expect(result).toEqual([
  expect.objectContaining({
    territoireCode: "DEPT-01",
    tauxDAvancementDépartemental: 80,
    tauxDAvancementRégional: 65,
    tauxDAvancementNational: 0,
  }),
]);

// 2. "doit renvoyer un taux départemental null pour une région"
// Given : NAT-FR et REG-84 applicables ; jalons 2026 : NAT 50, REG 65.
const result = await prismaChantierRepository.récupérerDonneesChantier(chantier.id, ["REG-84"], 2026);
expect(result).toEqual([
  expect.objectContaining({
    territoireCode: "REG-84",
    tauxDAvancementDépartemental: null,
    tauxDAvancementRégional: 65,
    tauxDAvancementNational: 50,
  }),
]);

// 3. "doit renvoyer des taux null si aucun jalon n'existe pour l'année demandée"
// Given : les trois territoires applicables ; jalons 2025 seulement : NAT 50, REG 65, DEPT 80.
const result = await prismaChantierRepository.récupérerDonneesChantier(chantier.id, ["DEPT-01"], 2026);
expect(result).toEqual([
  expect.objectContaining({
    tauxDAvancementDépartemental: null,
    tauxDAvancementRégional: null,
    tauxDAvancementNational: null,
  }),
]);

// 4. "doit renvoyer des taux régional et national null si la région et le national ne sont pas applicables"
// Given : NAT-FR et REG-84 avec est_applicable: false, DEPT-01 applicable ;
//         jalons 2026 : NAT 50, REG 65, DEPT 80.
const result = await prismaChantierRepository.récupérerDonneesChantier(chantier.id, ["DEPT-01"], 2026);
expect(result).toEqual([
  expect.objectContaining({
    tauxDAvancementDépartemental: 80,
    tauxDAvancementRégional: null,
    tauxDAvancementNational: null,
  }),
]);
```

- [ ] **Step 2 : vérifier qu'ils échouent**

Run : `pnpm exec vitest run --project server-integration src/server/chantiers/__tests__/infrastructure/adapters/PrismaChantierRepository.integration.test.ts -t "récupérerDonneesChantier"`
Attendu : 1 et 2 en échec (taux tirés du mandat : 33, 22, 11, ou `null` sans mandat), 4 en échec par `TypeError` (lecture sur un parent `undefined`). Le 3 passe déjà, puisque le mandat y est vide : il protège le cas « pas de jalon pour l'année » une fois le code changé.

- [ ] **Step 3 : implémenter la lecture dans le repository**

- Port et `PrismaChantierRepository.récupérerDonneesChantier` : troisième paramètre `jalon: number` ; l'include filtre `chantier_territoire_jalon` sur `{ jalon }` au lieu de `2025`.
- Les parents deviennent optionnels : `prismaChantierTerritoireReg` et `prismaChantierTerritoireNat` sont `… | undefined`, sans `!`. Garder le repli actuel sur le territoire lui-même pour une maille REG (région = lui-même) et NAT (national = lui-même).
- Taux, sur le modèle de `recupererPourExports` (l.895-915) :
  - `tauxDAvancementNational` : `verifyValeurIsNotNullOrUndefined(prismaChantierTerritoireNat?.chantier_territoire_jalon.at(0)?.taux_avancement)` ;
  - `tauxDAvancementRégional` : même lecture sur la région pour REG et DEPT, `null` sinon ;
  - `tauxDAvancementDépartemental` : même lecture sur le territoire pour DEPT, `null` sinon.
- `DonneeChantier` et le mapping : retrait de `tauxDAvancementAnnuel`.

- [ ] **Step 4 : brancher le contrat, la query et la route**

- `DonneeChantierContrat.ts` : `jalon: number` en tête de `DonneeChantierContrat` ; les trois taux en `number | null`, rendus tels quels ; retrait de `taux_avancement_annuel` et de l'import devenu inutile `formaterNumériqueOuValeurNonApplicable`. `presenterEnDonneeChantierContrat` prend `jalon` en troisième paramètre.
- `RecupererDonneesChantierQuery.handle` : troisième paramètre `jalon`, passé au repository et au présentateur. La réponse `{ message }` sans donnée ne change pas.
- Route `donnees.ts` : calcule le jalon avec `getAnneeDateDeBascule` (import `@/components/_commons/IndicateursChantier/Bloc/ValeurEtDate/getAnneeDateDeBascule`) et `configuration` (import `@/config`), comme `ListerIndicateursHandler.ts`, et le passe à `handle`.

- [ ] **Step 5 : vérifier que les tests passent**

Run : `pnpm exec vitest run --project server-integration src/server/chantiers/__tests__/infrastructure/adapters/PrismaChantierRepository.integration.test.ts`
Attendu : tout le fichier passe, dont les quatre nouveaux tests.

- [ ] **Step 6 : typer et formater**

Run : `pnpm exec tsc` puis `pnpm exec prettier --write` sur les fichiers de la tâche.
Attendu : aucune erreur de type.

### Task 2 : documentation OpenAPI et e2e

**Files :**
- Modify : `doc/api/pilote-api.yml` (schémas `DonneeChantierContrat` l.816 et `DonneeTerritoireChantierContrat` l.877 seulement)
- Modify : `tests/open-api/export-donnee-chantier.spec.ts`

**Interfaces :**
- Consumes : `DonneeChantierContrat` de la tâche 1 (`jalon: number`, taux `number | null`).

- [ ] **Step 1 : adapter l'e2e**

```ts
const jalonParDefaut = getAnneeDateDeBascule(
  new Date(),
  process.env.NEXT_PUBLIC_DATE_BASCULE_AFFICHAGE_VALEURS_ANNEE_PRECEDENTE ?? "2000-03-31",
);
// …
expect(donneeChantier).toMatchObject({ jalon: jalonParDefaut, chantier_id: "CH-129", … });
// DEPT-13, toEqual exact (ce qui vérifie aussi l'absence de taux_avancement_annuel) :
//   taux_avancement_dept: null, taux_avancement_region: null, taux_avancement_nat: null
```

Import de `getAnneeDateDeBascule` par l'alias `@/components/…`, comme `DonneeChantierContrat` par `@/server/…` dans ce fichier.

- [ ] **Step 2 : mettre la doc à jour**

- `DonneeChantierContrat.properties` : `jalon` en premier, `type: integer`, `example: 2026`, description « Année du jalon dont sont tirés les taux d'avancement (jalon de bascule) ».
- `DonneeTerritoireChantierContrat.properties` :
  - `taux_avancement_dept`, `taux_avancement_region`, `taux_avancement_nat` : `type: [number, 'null']` (notation de la l.500), `minimum`, `maximum` et `example` gardés ; descriptions qui citent le jalon et le cas `null` (maille non concernée, parent non applicable ou taux non calculé) ;
  - retrait de `taux_avancement_annuel`.
- Ne pas modifier les identifiants `x-stoplight` existants.

- [ ] **Step 3 : vérifier**

Run : `pnpm exec dotenv run -f .env.test -- pnpm lint`
Attendu : oxlint, tsc et prettier passent.

L'e2e n'est lancé qu'avec l'accord de l'utilisateur : `pnpm exec playwright test tests/open-api/export-donnee-chantier.spec.ts tests/gestion-token-api.spec.ts`.
