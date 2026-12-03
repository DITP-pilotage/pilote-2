# PVA : dernière VA depuis le dernier jalon, plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** le parcours PVA de la page chantier lit la dernière valeur d'avancement sur le dernier jalon, et non plus sur `valeur_actuelle_mandat` / `date_valeur_actuelle_mandat`. On corrige aussi quatre dates fausses des modales PVA.

**Architecture :** on renomme d'abord le champ (`derniereValeurAvancement`, `dateDerniereValeurAvancement`) dans les types, le contrat, les repositories et le client, sans changer la source. Ensuite, `PrismaIndicateurRepository` calcule le dernier jalon grâce à une fonction locale et passe sa date à `calculerStatutsProposition`, dans ses deux méthodes de détails. Les corrections de dates touchent seulement le client, dans un commit à part.

**Tech Stack :** Next.js, TypeScript, Prisma, Vitest (intégration sur base de test), react-hook-form.

**Spec :** `apps/pilote-ppg/docs/superpowers/specs/2026-12-03-pva-derniere-va-dernier-jalon-design.md`

Tous les chemins ci-dessous partent de `apps/pilote-ppg/`. Les numéros de ligne datent de `dev` à 7134c2d46.

## Global Constraints

- **Commits** : jamais sans l'accord explicite de Triko. Au début de l'exécution, lui demander s'il autorise un commit par tâche. Sinon, laisser le travail non commité. À la fin, il faut au moins deux commits : la source et le renommage (tâches 1 à 3), puis les dates (tâche 4), dans un commit séparé.
- **Format des commits** : `type(ppg): description en français`, sans ticket Jira. Terminer par la ligne `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Ni push ni PR** sans la demande de Triko.
- **Identifiants** : noms métier en français (`derniereValeurAvancement`, `dateDerniereValeurAvancement`, `trouverDernierJalon`). Aucune variable d'un ou deux caractères (`(indicateurJalon) =>`, pas `(j) =>`).
- **Libellés de l'UI** : inchangés.
- **Tests** : `expect(...).toEqual(...)` plutôt que `toHaveLength` suivi d'un accès par index. Pas d'autre commentaire que `// Given`, `// When`, `// Then`, sauf pour signaler une donnée propre au test.
- **Prettier** : seulement sur les fichiers modifiés (`pnpm exec prettier --write <fichiers>`).
- **Ne pas lancer** `pnpm eval`. Demander à Triko avant de lancer l'e2e.
- **Hors périmètre, à laisser tel quel** : `avancement.global`, `valeurCible`, `dateValeurCible`, `proposition.tauxAvancement`, le select de `recupererPourExports` (l.201-205), `GetIndicateursNonAJourQuery` et `PrismaIndicateurTerritoireValeurEvenementRepository` (PR 7 et 8).
- **Formats de date existants** : `formatDate` (ISO) dans `convertirEnDetailsIndicateurs`, `toLocaleString()` dans `convertirEnDetailsIndicateursTerritoires`.

## Review Focus

1. **Ordre de chargement des jalons** : Prisma ne garantit aucun ordre. Le dernier jalon est celui de plus grande année, quel que soit l'ordre. Le test de la tâche 2 crée le jalon 2026 avant le 2025.
2. **Pas de repli** : si le dernier jalon n'a pas de VA, la dernière VA est nulle et la ligne PVA disparaît, même si un jalon plus ancien a une VA. C'est la règle d'Albert, à valider avec le PO. Test en tâche 2.
3. **Indicateur sans aucun jalon** : la dernière VA est nulle et les statuts aussi, sans plantage. Test en tâche 2.
4. **Champs du jalon de la page dans `récupérerDétailsTerritoirePourUnIndicateur`** : ils viennent toujours du jalon de la page, alors que tous les jalons sont désormais chargés. Test en tâche 3.
5. **Page d'une année passée** (`?jalon=2025`) : la ligne PVA et ses modales s'affichent toujours, avec la dernière VA, pas celle de 2025. Vérification dans le navigateur en tâche 4.

---

### Task 1 : Renommer le champ, sans changer la source

**Files :**
- Modify : `src/server/chantiers/domain/DetailsIndicateurs.ts:42,45`
- Modify : `src/shared/indicateur/DetailsIndicateur.interface.ts:62,65`
- Modify : `src/server/chantiers/app/contrats/DetailsIndicateursTerritoireContrat.ts:22-26`
- Modify : `src/server/chantiers/infrastructure/adapters/PrismaIndicateurRepository.ts:1036-1037,1060-1062,1159-1162`
- Modify : `src/server/chantiers/infrastructure/sql/IndicateurSQLRepository.ts:108-111`
- Modify (client) : `src/client/components/_commons/IndicateursChantier/Bloc/` : `IndicateurBloc.tsx:276`, `IndicateurPropositionValeur.tsx:54`, `ModalePropositionValeurAvancement/ModalePropositionValeurAvancement.tsx`, `ModalePropositionValeurAvancement/useModalePropositionValeurAvancement.ts`, `ModaleAccepterPropositionValeurAvancement/ModaleAccepterPropositionValeurAvancement.tsx`, `ModaleAccuserReceptionPropositionValeurAvancement/ModaleAccuserReceptionPropositionValeurAvancement.tsx`, `ModaleSuppressionValeurAvancement/ModaleSuppressionValeurAvancement.tsx`
- Test : `src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts:2668-2669`

**Interfaces :**
- Produces : dans `DetailsIndicateur` (serveur) et `DétailsIndicateur` (partagé), `derniereValeurAvancement: number | null` et `dateDerniereValeurAvancement: string | null` remplacent `valeurAvancementMandat` et `dateValeurAvancementMandat`.

- [ ] **Step 1 : Préparer le worktree**

À la racine du dépôt : `pnpm install`. Puis, dans `apps/pilote-ppg` : `pnpm exec dotenv run -f .env.test -- pnpm exec prisma generate`.
Attendu : le client Prisma est généré, sans erreur.

- [ ] **Step 2 : Renommer les deux champs partout**

Dans les fichiers listés :
- `valeurAvancementMandat` devient `derniereValeurAvancement` ;
- `dateValeurAvancementMandat` devient `dateDerniereValeurAvancement` ;
- dans `useModalePropositionValeurAvancement.ts`, les variables locales `moisDateValeurAvancementMandat` et `valeurAvancementMandat` deviennent `moisDateDerniereValeurAvancement` et `derniereValeurAvancement`.

`PrismaIndicateurRepository` lit encore le mandat à cette étape : seules les clés changent. Dans `IndicateurSQLRepository`, les deux champs valent `null` (le rapport détaillé n'affiche pas de PVA), et la lecture des deux colonnes mandat disparaît. Dans le test l.2668-2669, renommer les deux clés en gardant les mêmes valeurs attendues.

Vérification : `git grep -n "valeurAvancementMandat\|dateValeurAvancementMandat" -- src` ne renvoie rien.

- [ ] **Step 3 : Lint**

Run : `pnpm exec dotenv run -f .env.test -- pnpm lint`
Attendu : oxlint, tsc et `format:check` passent.

- [ ] **Step 4 : Tests du repository**

Run : `pnpm test:server:integration src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts src/server/chantiers/infrastructure/sql/IndicateurSQLRepository.integration.test.ts`
Attendu : PASS.

Si des tests qui créent un utilisateur échouent sur une colonne manquante, la base de test locale est en retard de migrations. Demander à Triko avant `pnpm exec dotenv run -f .env.test -- pnpm exec prisma migrate deploy`.

- [ ] **Step 5 : Commit (si Triko l'autorise)**

`refactor(ppg): PVA, le champ « dernière valeur d'avancement » ne porte plus le nom du mandat`

### Task 2 : Dernier jalon dans `recupererDetailsParChantierIdEtTerritoire` et dans les statuts

**Files :**
- Modify : `src/server/chantiers/infrastructure/adapters/PrismaIndicateurRepository.ts` (fonction locale, `convertirEnDetailsIndicateurs` l.1105-1219, `calculerStatutsProposition` l.1309-1323, appel l.1014)
- Test : `src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts` (`describe("#recupererDetailsParChantierIdEtTerritoire")`, l.250-2533)

**Interfaces :**
- Consumes : les champs de la tâche 1.
- Produces :
  - `trouverDernierJalon(jalons: PrismaIndicateurTerritoireJalon[]): PrismaIndicateurTerritoireJalon | undefined`, fonction locale au fichier : l'élément de plus grande année `jalon`, `undefined` si la liste est vide ;
  - `calculerStatutsProposition(indicateurRow, dateDerniereValeurAvancement: Date | null)`.

- [ ] **Step 1 : Retirer les fixtures mandat des tests de statuts**

Dans les 7 tests qui posent `date_valeur_actuelle_mandat` (l.1382, 1475, 1579, 1683, 1772, 1850, 1950), supprimer cette ligne. Chacun a déjà un jalon 2025 qui porte la même `date_valeur_actuelle` : il devient le dernier jalon.

- [ ] **Step 2 : Écrire les nouveaux tests**

Dans `describe("#recupererDetailsParChantierIdEtTerritoire")`, avec la même mise en place que le test l.1357 (chantier, `chantierTerritoire` NAT-FR, `indicateurIdentite`, `indicateurTerritoire` NAT-FR) :

```ts
it(
  "la dernière valeur d'avancement vient du dernier jalon, ni du jalon de la page ni du mandat",
  createIntegrationTest(async () => {
    // Given
    // indicateurTerritoire NAT-FR : valeur_actuelle_mandat 999, date_valeur_actuelle_mandat 2025-03-01
    // Le jalon 2026 est créé avant le jalon 2025 : l'ordre de chargement ne doit pas compter
    // jalon 2026 : valeur_actuelle 80, date_valeur_actuelle 2026-01-01
    // jalon 2025 : valeur_actuelle 50, date_valeur_actuelle 2025-03-01
    // PROPOSITION_VALEUR_CREEE : date_valeur 2025-06-01, date_creation 2025-06-10, valeur 60, ordre 1

    // When : recupererDetailsParChantierIdEtTerritoire(chantier.id, ["NAT-FR"], 2025, dateDerniereExecutionDatajobs)

    // Then
    expect(result[indicateur.id]["NAT-FR"]).toEqual(
      expect.objectContaining({
        derniereValeurAvancement: 80,
        dateDerniereValeurAvancement: "2026-01-01T00:00:00.000Z",
        valeurAvancement: 50,
        propositionStatutTerritoire: null,
        propositionStatutDirectionProjet: null,
      }),
    );
  }),
);
```

La proposition du 2025-06-01 est postérieure au mandat et à la VA du jalon 2025, mais antérieure au dernier jalon. Elle doit donc être écartée des statuts.

Second test, `"sans repli : un dernier jalon sans VA ou aucun jalon donnent une dernière valeur d'avancement nulle"` :
- NAT-FR a un jalon 2025 (VA 50, 2025-03-01) et un jalon 2026 sans VA ;
- un second territoire, DEPT-01 (`chantierTerritoire` et `indicateurTerritoire`), n'a aucun jalon ;
- chacun a une `PROPOSITION_VALEUR_CREEE` datée du 2026-01-01 ;
- appel avec `["NAT-FR", "DEPT-01"]` et le jalon 2025.

Pour les deux territoires, on attend `derniereValeurAvancement: null`, `dateDerniereValeurAvancement: null`, `propositionStatutTerritoire: null` et `propositionStatutDirectionProjet: null`.

- [ ] **Step 3 : Vérifier qu'ils échouent**

Run : `pnpm test:server:integration src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts -t "recupererDetailsParChantierIdEtTerritoire"`
Attendu : FAIL. Le nouveau test reçoit 999 au lieu de 80. Les 7 tests de statuts reçoivent des statuts `null`, puisque le mandat est absent.

- [ ] **Step 4 : Implémenter**

- Ajouter `trouverDernierJalon` (réduction sur `jalon`, sans trier ni modifier la liste).
- `calculerStatutsProposition` prend `dateDerniereValeurAvancement: Date | null` et l'utilise à la place de `indicateurRow.date_valeur_actuelle_mandat`. Le reste ne change pas.
- `convertirEnDetailsIndicateurs` :
  - `const dernierJalon = trouverDernierJalon(indicateurRow.indicateur_territoire_jalon)` ;
  - passer `dernierJalon?.date_valeur_actuelle ?? null` à `calculerStatutsProposition` ;
  - `derniereValeurAvancement: dernierJalon?.valeur_actuelle ?? null` ;
  - `dateDerniereValeurAvancement: formatDate(dernierJalon?.date_valeur_actuelle ?? null)`.
- Appel l.1014 (`convertirEnDetailsIndicateursTerritoires`) : passer provisoirement `indicateurRow.date_valeur_actuelle_mandat`. La tâche 3 le remplace.

- [ ] **Step 5 : Vérifier**

Run : `pnpm test:server:integration src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts`
Attendu : PASS (toutes les méthodes du fichier).

- [ ] **Step 6 : Commit (si Triko l'autorise)**

`fix(ppg): PVA, la dernière valeur d'avancement de la page chantier vient du dernier jalon`

### Task 3 : Dernier jalon dans `récupérerDétailsTerritoirePourUnIndicateur`

**Files :**
- Modify : `src/server/chantiers/infrastructure/adapters/PrismaIndicateurRepository.ts` (`récupérerDétailsTerritoirePourUnIndicateur` l.870-974, `convertirEnDetailsIndicateursTerritoires` l.976-1103)
- Test : `src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts` (`describe("#récupérerDétailsTerritoirePourUnIndicateur")`, l.2534-5377)

**Interfaces :**
- Consumes : `trouverDernierJalon` et `calculerStatutsProposition(indicateurRow, dateDerniereValeurAvancement)` de la tâche 2.
- Produces : `convertirEnDetailsIndicateursTerritoires(territoires, indicateurRows, jalon: number, dateDerniereExecutionDatajobs, evenementsMailles, metadataIndicateur)`. Le paramètre `jalon` est inséré en troisième position, comme dans `convertirEnDetailsIndicateurs`.

- [ ] **Step 1 : Convertir les fixtures mandat**

Dans les tests du describe qui posent `valeur_actuelle_mandat` ou `date_valeur_actuelle_mandat` :
- **DEPT-02** (mandat au 2026-01-12, l.3746, 3906, 4070, 4247, 4406, 4550, 4721) : il a déjà un jalon 2025 à la même date. Supprimer les lignes mandat.
- **DEPT-01** (mandat 10 au 2025-05-06, sans jalon) : remplacer par un `fixtures.indicateurTerritoireJalon` avec `jalon: 2026` (pas 2025, pour ne pas toucher aux champs du jalon de la page), `valeur_actuelle: 10` et `date_valeur_actuelle: new Date("2025-05-06")`. Garder les `territoire_code`, `code_insee`, `maille` et `zone_id` de DEPT-01.

Dans le test « sans PVA » (l.2535), les assertions l.2668-2669 deviennent `derniereValeurAvancement` 10 et `dateDerniereValeurAvancement` `new Date("2025-05-06").toLocaleString()`.

- [ ] **Step 2 : Écrire le nouveau test**

Même mise en place que le test l.2535 (chantier, habilitations, DEPT-01 et DEPT-02, `jalon = 2025`) :

```ts
it(
  "la dernière valeur d'avancement vient du dernier jalon, les champs annuels du jalon de la page",
  createIntegrationTest(async () => {
    // Given
    // indicateurTerritoire DEPT-02 : valeur_actuelle_mandat 999, date_valeur_actuelle_mandat 2025-03-01
    // Le jalon 2026 est créé avant le jalon 2025 : l'ordre de chargement ne doit pas compter
    // jalon 2026 DEPT-02 : valeur_actuelle 80, date_valeur_actuelle 2026-01-01, valeur_cible 200, taux_avancement 90
    // jalon 2025 DEPT-02 : valeur_actuelle 50, date_valeur_actuelle 2025-03-01, valeur_cible 100, taux_avancement 40
    // PROPOSITION_VALEUR_CREEE DEPT-02 : date_valeur 2025-06-01, date_creation 2025-06-10, valeur 60, ordre 1

    // When : récupérerDétailsTerritoirePourUnIndicateur(indicateur.id, habilitations, ProfilEnum.SERVICES_DECONCENTRES_DEPARTEMENT, 2025, dateDerniereExecutionDatajobs)

    // Then
    expect(result["DEPT-02"]).toEqual(
      expect.objectContaining({
        derniereValeurAvancement: 80,
        dateDerniereValeurAvancement: new Date("2026-01-01").toLocaleString(),
        valeurAvancement: 50,
        valeurCibleAnnuelle: 100,
        avancement: expect.objectContaining({ annuel: 40 }),
        listeValeursCiblesAnnuelles: [{ annee: 2025, valeurCible: 100 }],
        propositionStatutTerritoire: null,
        propositionStatutDirectionProjet: null,
      }),
    );
  }),
);
```

- [ ] **Step 3 : Vérifier qu'il échoue**

Run : `pnpm test:server:integration src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts -t "récupérerDétailsTerritoirePourUnIndicateur"`
Attendu : FAIL. Le nouveau test reçoit la valeur du mandat, et les tests de statuts DEPT-02 reçoivent des statuts nuls.

- [ ] **Step 4 : Implémenter**

- `récupérerDétailsTerritoirePourUnIndicateur` :
  - `indicateur_territoire_jalon: true` (sans `where`) ;
  - passer `jalon` à `convertirEnDetailsIndicateursTerritoires`.
- `convertirEnDetailsIndicateursTerritoires` :
  - jalon de la page par `find((indicateurJalon) => indicateurJalon.jalon === jalon)`, au lieu de `.at(0)` ;
  - `dernierJalon = trouverDernierJalon(...)`, dont la date est passée à `calculerStatutsProposition` ;
  - `derniereValeurAvancement` = `valeur_actuelle` du dernier jalon, via `verifyValeurIsNotNullOrUndefined`, comme les autres champs de la méthode ;
  - `dateDerniereValeurAvancement: dernierJalon?.date_valeur_actuelle?.toLocaleString() ?? null` ;
  - `listeValeursCiblesAnnuelles` : ne garder que le jalon de la page (filtre sur `jalon`).

Vérification : `git grep -n "valeur_actuelle_mandat" -- src/server/chantiers/infrastructure/adapters/PrismaIndicateurRepository.ts` ne renvoie plus que le select de `recupererPourExports` (l.201-202).

- [ ] **Step 5 : Vérifier**

Run : `pnpm test:server:integration src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts`
Attendu : PASS.

Run : `pnpm test:server`
Attendu : PASS. Le compteur PVA d'Albert et les statistiques de cartographie passent aussi par cette méthode.

- [ ] **Step 6 : Commit (si Triko l'autorise)**

`fix(ppg): PVA, les détails par indicateur lisent aussi la dernière valeur d'avancement sur le dernier jalon`

### Task 4 : Corriger les quatre dates des modales PVA

**Files :**
- Modify : `src/client/components/_commons/IndicateursChantier/Bloc/ModalePropositionValeurAvancement/ModalePropositionValeurAvancement.tsx:286-292,372-375`
- Modify : `src/client/components/_commons/IndicateursChantier/Bloc/ModaleSuppressionValeurAvancement/ModaleSuppressionValeurAvancement.tsx:139-146,211-216`
- Modify : `src/client/components/_commons/IndicateursChantier/Bloc/ModaleAccepterPropositionValeurAvancement/ModaleAccepterPropositionValeurAvancement.tsx:303-306`

**Interfaces :**
- Consumes : `proposition.dateValeurAvancement` (chaîne ISO, déjà exposée) et le champ de formulaire `moisValeurAvancement` (`MM/YYYY`).

- [ ] **Step 1 : Remplacer les sources de date**

- **Proposition, en modification** (sous « Valeur modifiée », l.286-292) : `formaterDate(detailIndicateurDuTerritoire.proposition?.dateValeurAvancement, "MM/YYYY")`.
- **Proposition, récapitulatif de l'étape 2** (l.372-375) : `reactHookForm.getValues("moisValeurAvancement")`, déjà au format `MM/YYYY`, sans `formaterDate`, toujours entre parenthèses.
- **Suppression, étapes 1 et 2** (l.139-146 et 211-216) : `formaterDate(detailIndicateur.proposition?.dateValeurAvancement, "MM/YYYY")`.
- **Acceptation, récapitulatif « acceptée avec modification »** (l.303-306) : `formaterDate(detailIndicateur.proposition?.dateValeurAvancement, "MM/YYYY")`.

- [ ] **Step 2 : Lint**

Run : `pnpm exec dotenv run -f .env.test -- pnpm lint`
Attendu : PASS.

- [ ] **Step 3 : Vérifier dans le navigateur**

Lancer le serveur e2e (`preview_start` avec `pilote-ppg-e2e`), puis se connecter par `/api/auth/signin` en coordinateur départemental (`pva.coordinateur.dept@example.com`).

Sur `/chantier/129/DEPT-56?jalon=2025`, IND-021 n'a pas de VA en 2025, alors que sa dernière VA vaut 100 au 09/2025 :
- **Ligne PVA** : elle s'affiche toujours (Review Focus 5).
- **Récapitulatif de l'étape 2 de la proposition** : il montre le mois choisi (09/2025), et non une date vide.
- **Acceptation** : se connecter en direction de projet (`pva.dir.projet@example.com`), toujours avec `?jalon=2025`. Dans le récapitulatif « acceptée avec modification », la date est celle de la proposition (09/2025), et non une date vide.

Les corrections « Valeur modifiée » et suppression ne se voient que si la date de la proposition diffère de la dernière VA, c'est-à-dire avec le flag `NEXT_PUBLIC_FF_PVA_VALEUR_DIFFERENTE` allumé. Demander à Triko avant d'allumer le flag par la gestion de contenu de la base e2e. Sinon, se contenter de la relecture du diff.

Le seed e2e est rechargé au début de chaque run e2e (`tests/global-setup.ts`) : les propositions créées à la main ne le gênent pas.

Faire une capture de chaque modale vérifiée. Arrêter le serveur ensuite.

- [ ] **Step 4 : Commit séparé (si Triko l'autorise)**

`fix(ppg): PVA, les modales datent la valeur proposée du mois de la proposition`

### Task 5 : Vérification finale et description de PR

**Files :**
- Create : `/Users/tristanconti/Library/Application Support/Claude/side-session-notes/local_2bd0c8d3-6f2b-4fd1-a0b9-cce9638aea00/pr6-description.md` (hors dépôt)

- [ ] **Step 1 : Suites complètes**

Run : `pnpm exec dotenv run -f .env.test -- pnpm lint`, puis `pnpm test:server` et `pnpm test:client`.
Attendu : tout passe.

- [ ] **Step 2 : Proposer l'e2e à Triko**

Si Triko accepte, lancer `pnpm test:e2e tests/proposition-valeur-avancement.spec.ts`.
Attendu : 5 tests sur 5 passent. Dans le seed, le dernier jalon (2026) d'IND-021 à IND-024 porte la même VA que le mandat.

- [ ] **Step 3 : Rédiger la description de PR**

Titre : `fix(ppg): PVA, la dernière valeur d'avancement vient du dernier jalon et non plus du mandat`.

La description reprend la section « Branche et PR » de la spec :
- le **dernier jalon est à valider avec le PO**, avec l'exemple du 15 janvier 2027 et les 108 000 lignes identiques sur la copie de prod ;
- statuts, affichage et mails Brevo ne changent pas ;
- les quatre dates corrigées, et quand l'effet se voit ;
- ce qui reste pour la PR 8 ;
- la PR sera sans doute empilée sur #2854.

La terminer par `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

- [ ] **Step 4 : Rendre la main**

Donner le tableau fait / reste à Triko. Ne pas rebaser sur #2854, ne pas pousser et ne pas ouvrir la PR sans sa demande.
