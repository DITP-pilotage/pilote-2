# API publique indicateur sur le jalon de bascule : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** la route `GET /api/open-api/chantier/{chantierId}/indicateur/{indicateurId}/donnees` lit le jalon de bascule au lieu du mandat, perd cinq champs et expose `jalon`.

> **Révision du 2026-12-07** : les cinq champs ne sont plus supprimés. Ils sont gardés en champs dépréciés, qui reprennent la valeur de leurs remplaçants (voir la spec). Les étapes ci-dessous décrivent la première version, qui les supprimait.

**Architecture:** `listerParIndicId` charge déjà le jalon de bascule ; on change le mapping (`convertirEnDonneeIndicateur`), le domaine `DonneeIndicateur` et le presenter. Le handler, qui calcule le jalon, le passe au presenter.

**Tech Stack:** Next.js API routes, Prisma, Vitest (unitaire et intégration), Playwright (e2e open-api).

**Spec:** `apps/pilote-ppg/docs/superpowers/specs/2026-12-02-api-indicateur-jalon-bascule-design.md`

## Global Constraints

- Commandes depuis `apps/pilote-ppg`. Le worktree n'a pas de `.env` : préfixer par `pnpm exec dotenv run -f .env.test --` (lint, tests d'intégration).
- Pas de commit ni de PR sans demande explicite de Triko. Pas d'e2e sans son accord.
- Ne pas toucher : colonnes mandat en base, dbt, schéma `DonneeChantierContrat`, `info.version` de la doc.
- Pas de helper de bascule partagé avec la route chantier.
- Nom et type du nouveau champ : `jalon: number` (doc : `type: integer`).
- Tests : `expect(result).toEqual([...])` plutôt que `toHaveLength` + index (CLAUDE.md de pilote-ppg).

## Review Focus

1. Jalon de bascule absent pour un territoire : `valeur_cible`, `date_valeur_cible`, `taux_avancement` à `null`, jamais la valeur mandat. Couvert par la tâche 1 (territoire REG-01 sans jalon demandé, mandat renseigné).
2. Taux d'avancement à 0 sur le jalon : rendu `0`, pas `null` (`verifyValeurIsNotNullOrUndefined` garde le 0). Couvert par la tâche 1.
3. Plus aucune lecture de `*_mandat` dans `convertirEnDonneeIndicateur`. Vérifié à la relecture (grep).

---

### Task 1 : domaine, repository et presenter sur le jalon

**Files:**

- Modify: `src/server/chantiers/domain/DonneeIndicateur.ts`
- Modify: `src/server/chantiers/app/builder/DonneeIndicateurBuilder.ts`
- Modify: `src/server/chantiers/infrastructure/adapters/PrismaIndicateurRepository.ts` (`convertirEnDonneeIndicateur`, l.45-86)
- Modify: `src/server/chantiers/app/contrats/DonneeIndicateurContrat.ts`
- Modify: `src/server/chantiers/infrastructure/handlers/ListerIndicateursHandler.ts`
- Test: `src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts` (`#listerParIndicId`)
- Test: `src/server/chantiers/__tests__/usecases/ListerDonneesIndicateurParIndicIdUseCase.unit.test.ts`

**Interfaces:**

- Produces : `DonneeIndicateur` avec les getters `indicId`, `zoneId`, `maille`, `codeInsee`, `territoireCode`, `valeurInitiale`, `dateValeurInitiale`, `valeurAvancement`, `dateValeurAvancement`, `valeurCible: number | null`, `dateValeurCible: Date | null`, `tauxAvancement: number | null`, `estBarometre`. Disparaissent : `valeurCibleAnnuelle`, `dateValeurCibleAnnuelle`, `tauxAvancementAnnuel`, `valeurCibleGlobale`, `dateValeurCibleGlobale`, `tauxAvancementGlobale`.
- Produces : `DonneeIndicateurBuilder.withValeurCible(number)`, `withDateValeurCible(Date)`, `withTauxAvancement(number)`.
- Produces : `presenterEnDonneeIndicateurContrat(chantierId: string, jalon: number, listeDonneesIndicateurs: DonneeIndicateur[]): DonneeIndicateurContrat`, avec `DonneeIndicateurContrat = { indic_id, est_barometre, chantier_id, jalon: number, donnees_territoires }` et `DonneeTerritoireContrat` sans `valeur_actuelle`, `date_valeur_actuelle`, `valeur_cible_annuelle`, `date_valeur_cible_annuelle`, `taux_avancement_annuel`.

- [ ] **Step 1 : réécrire les deux tests `#listerParIndicId`**

Dans les deux tests, les fixtures `indicateurTerritoire` de NAT-FR et REG-01 reçoivent des valeurs mandat qui ne correspondent à aucun jalon : `valeur_cible_mandat: 99`, `date_valeur_cible_mandat: new Date("2026-12-31")`, `taux_avancement_mandat: 88`. Les jalons NAT-FR distinguent cible et taux (2024 : cible 20, taux 10 ; 2025 : cible 22, taux 0). Assertions avec `toIncludeSameMembers` + `objectContaining` :

- jalon 2025 : NAT-FR `{ valeurCible: 22, dateValeurCible: new Date("2025-12-06"), tauxAvancement: 0, valeurAvancement: 25, dateValeurAvancement: new Date("2025-12-06") }` ; REG-01 `{ valeurCible: 22, tauxAvancement: 13, valeurAvancement: 30 }` ;
- jalon 2024 : NAT-FR `{ valeurCible: 20, dateValeurCible: new Date("2024-12-06"), tauxAvancement: 10, valeurAvancement: 20 }` ; REG-01 (pas de jalon 2024) `{ valeurCible: null, dateValeurCible: null, tauxAvancement: null, valeurAvancement: null, dateValeurAvancement: null }`.

- [ ] **Step 2 : lancer, constater l'échec**

Run : `pnpm exec dotenv run -f .env.test -- pnpm vitest run --project server-integration src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts -t listerParIndicId`
Expected : FAIL (`valeurCible`, `tauxAvancement` absents de l'objet).

- [ ] **Step 3 : implémenter domaine, builder, mapping, contrat et handler**

- `convertirEnDonneeIndicateur` : `valeurCible`, `dateValeurCible`, `tauxAvancement` lisent `indicateurTerritoireJalon?.valeur_cible`, `?.date_valeur_cible`, `?.taux_avancement` avec le même traitement qu'aujourd'hui pour les champs annuels (`verifyValeurIsNotNullOrUndefined`, `|| null` pour la date).
- Le handler garde le calcul du jalon dans une constante, la passe au use case et au presenter.

- [ ] **Step 4 : réécrire le test unitaire du use case**

Un seul `it` : le repository mocké renvoie deux `DonneeIndicateur` construites avec `withValeurCible`, `withDateValeurCible`, `withTauxAvancement` ; on attend `expect(listeDonneesIndicateurs).toEqual([donneeIndicateur1, donneeIndicateur2])` et `expect(indicateurRepository.listerParIndicId).toHaveBeenCalledWith({ indicId: "IND-001", jalon: 2024 })`.

- [ ] **Step 5 : lancer les tests, constater le succès**

Run : la commande du step 2, puis `pnpm vitest run --project server-unit src/server/chantiers/__tests__/usecases/ListerDonneesIndicateurParIndicIdUseCase.unit.test.ts`
Expected : PASS.

### Task 2 : doc OpenAPI et e2e

**Files:**

- Modify: `doc/api/pilote-api.yml` (schémas `DonneeIndicateurContrat`, l.601, et `DonneeTerritoireIndicateurContrat`, l.645)
- Test: `tests/open-api/export-donnee-indic-quanti.spec.ts`

**Interfaces:**

- Consumes : `DonneeIndicateurContrat` de la tâche 1.

- [ ] **Step 1 : adapter l'e2e**

Calculer `jalonDeBascule` en tête de fichier comme `tests/export-csv-indicateur.spec.ts:7-11` (`getAnneeDateDeBascule(new Date(), process.env.NEXT_PUBLIC_DATE_BASCULE_AFFICHAGE_VALEURS_ANNEE_PRECEDENTE ?? "2000-03-31")`). Assertion ajoutée : `expect(donneeIndicateur.jalon).toEqual(jalonDeBascule)`. L'objet NAT-FR attendu perd les cinq champs supprimés ; les autres valeurs ne changent pas (seed IND-021 NAT-FR, jalon 2026 : VA 0 au 2025-06-01, cible et taux vides).

- [ ] **Step 2 : mettre à jour la doc**

- `DonneeIndicateurContrat` : propriété `jalon`, `type: integer`, `example: 2026`, description : année du jalon dont viennent la valeur d'avancement, la valeur cible et le taux d'avancement, soit l'année en cours, soit l'année précédente avant la date de bascule. Placée avant `donnees_territoires`.
- `DonneeTerritoireIndicateurContrat` :
  - retirer `valeur_actuelle`, `date_valeur_actuelle`, `valeur_cible_annuelle`, `date_valeur_cible_annuelle`, `taux_avancement_annuel` ;
  - descriptions de `valeur_avancement`, `date_valeur_avancement`, `valeur_cible`, `date_valeur_cible`, `taux_avancement` : valeurs du jalon (taux : « Taux d'avancement de l'indicateur sur le jalon. ») ;
  - `valeur_initiale` : `type: number`, exemple `12.5`, « Valeur initiale (VI) » ; ajouter `date_valeur_initiale` (`type: string`, `format: date`, exemple `'2022-12-01'`, « Date de la VI »). Ne pas réutiliser d'identifiant `x-stoplight` existant pour la nouvelle propriété : l'omettre.

- [ ] **Step 3 : vérifier la doc et le typage de l'e2e**

Run : `pnpm exec dotenv run -f .env.test -- pnpm lint` (oxlint couvre `tests/`, tsc vérifie le contrat). YAML : `node -e "require('js-yaml').load(require('fs').readFileSync('doc/api/pilote-api.yml','utf8'))"` (ou l'outil YAML disponible).
Expected : aucune erreur.

- [ ] **Step 4 : e2e, avec l'accord de Triko**

Run : `pnpm test:e2e tests/open-api/export-donnee-indic-quanti.spec.ts` (serveur e2e requis).
Expected : PASS.
