# PR 7 : Albert et rapport PVA sur le dernier jalon, plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** la colonne « Dernière VA » des indicateurs à compléter, la VA du tableau des PVA d'Albert et la VA de référence du mail hebdomadaire des PVA lisent le dernier jalon au lieu du mandat ou du jalon de bascule.

**Architecture :** un select Prisma `derniereValeurSelect` (dernier jalon : valeur et date) exporté par `indicateurNonAJour.ts` et partagé par les trois requêtes d'Albert. Le repository du rapport PVA, dans un autre module, écrit le même select en ligne. Aucun contrat ni composant client ne change.

**Tech Stack :** TypeScript, Prisma, Vitest (projets `server-unit` et `server-integration`).

**Spec :** `apps/pilote-ppg/docs/superpowers/specs/2026-12-03-albert-rapport-pva-dernier-jalon-design.md`

## Global Constraints

- Règle de la dernière VA : `indicateur_territoire_jalon` avec `orderBy: { jalon: "desc" }, take: 1`. Jamais le jalon de bascule ni le mandat.
- Plus aucune lecture de `valeur_actuelle_mandat` ni de `date_valeur_actuelle_mandat` dans les fichiers de production touchés. Les fixtures de test qui en remplissent une pour prouver qu'elle est ignorée restent jusqu'à la PR 11.
- Nommage : métier en français, technique en anglais (`derniereValeurSelect`).
- Tests : `expect(result).toEqual([...])`, commentaires limités au given/when/then et aux données propres au test.
- Pas d'evals (`pnpm eval`), pas d'e2e.
- Pas de commit ni de PR sans la demande de Triko.
- Prettier uniquement sur les fichiers modifiés.

Commandes, depuis `apps/pilote-ppg` du worktree :
- prérequis d'un worktree neuf : `pnpm install` à la racine du dépôt, puis `pnpm exec dotenv run -f .env.test -- pnpm exec prisma generate` ;
- intégration : `pnpm test:server:integration <fichier>` ;
- unitaire : `pnpm test:server:unit <fichier>` ;
- lint : `pnpm exec dotenv run -f .env.test -- pnpm lint` (un worktree n'a pas de `.env`).

## Review Focus

- **Plusieurs jalons pour une ligne** : le jalon le plus élevé l'emporte, quel que soit l'ordre d'insertion. Chaque tâche insère le jalon le plus ancien en premier : sans le tri, le test échoue.
- **Dernier jalon sans date alors qu'un jalon plus ancien en a une** : la dernière VA vaut `null` (« Non renseignée », ou « sans donnée » sur la carte). C'est la règle du chantier, déjà couverte par `GetTerritoiresNonAJourQuery` (Morbihan, « jalon présent mais sans valeur »). Les jalons étant cumulatifs dans dbt, ce cas ne se produit pas en base. Pas de test supplémentaire.
- **VA décimale dans le mail** (50,5) : rendue `"50.5"`, comme aujourd'hui. Couvert par la tâche 3.

---

### Task 1 : select partagé et indicateurs à compléter

**Files :**
- Modify : `src/server/chantiers/infrastructure/queries/indicateurNonAJour.ts`
- Modify : `src/server/chantiers/infrastructure/queries/GetTerritoiresNonAJourQuery.ts:24-28`
- Modify : `src/server/chantiers/infrastructure/queries/GetIndicateursNonAJourQuery.ts:48, 72-74`
- Test : `src/server/chantiers/__tests__/infrastructure/queries/GetIndicateursNonAJourQuery.integration.test.ts:80-97`

**Interfaces :**
- Produces : `export const derniereValeurSelect = { orderBy: { jalon: "desc" }, take: 1, select: { valeur_actuelle: true, date_valeur_actuelle: true } } as const;` dans `indicateurNonAJour.ts`. À utiliser comme valeur de la relation `indicateur_territoire_jalon` dans un `select` ou un `include` Prisma. Le résultat est un tableau d'au plus un élément `{ valeur_actuelle: number | null; date_valeur_actuelle: Date | null }`.

- [ ] **Step 1 : réécrire les fixtures du premier test (« renvoie une ligne par territoire en retard… »)**

Pour Finistère : la date mandat devient une valeur divergente, et deux jalons sont ajoutés, le plus ancien en premier. Ille-et-Vilaine perd sa date mandat (la ligne est à jour, donc exclue). L'assertion ne change pas : Finistère attend toujours `dateDerniereValeur: "2026-01-01"`.

```ts
await fixtures.indicateurTerritoire({
  id: indicateur.id,
  chantier_id: chantier.id,
  ...FINISTERE,
  est_applicable: true,
  est_a_jour: false,
  // déprécié : ignoré au profit de la date du dernier jalon
  date_valeur_actuelle_mandat: new Date("2024-01-01"),
  prochaine_date_maj: new Date("2026-05-31"),
});
for (const [jalon, date] of [
  [2025, "2025-06-01"],
  [2026, "2026-01-01"],
] as const) {
  await fixtures.indicateurTerritoireJalon({
    id: indicateur.id,
    territoire_code: FINISTERE.territoire_code,
    code_insee: FINISTERE.code_insee,
    maille: FINISTERE.maille,
    zone_id: FINISTERE.zone_id,
    jalon,
    date_valeur_actuelle: new Date(date),
  });
}
```

(`FINISTERE` contient `territoire_nom`, qui n'est pas une colonne de `indicateur_territoire_jalon` : d'où les champs listés un à un.)

- [ ] **Step 2 : vérifier que le test échoue**

Run : `pnpm test:server:integration src/server/chantiers/__tests__/infrastructure/queries/GetIndicateursNonAJourQuery.integration.test.ts`
Expected : FAIL sur le premier test, `dateDerniereValeur` reçu `"2024-01-01"` au lieu de `"2026-01-01"`.

- [ ] **Step 3 : exporter `derniereValeurSelect` et l'utiliser dans les deux requêtes non à jour**

- `indicateurNonAJour.ts` : ajouter l'export décrit dans Interfaces.
- `GetTerritoiresNonAJourQuery.ts` : supprimer la constante privée `derniereValeurSelect` (l.24-28) et importer celle de `./indicateurNonAJour`. Les types de `etatLigne` et `dateDerniereValeur` restent compatibles.
- `GetIndicateursNonAJourQuery.ts` : dans le `select`, `indicateur_territoire_jalon: derniereValeurSelect` remplace `date_valeur_actuelle_mandat: true`. `dateDerniereValeur` : `toISODate` de `ligne.indicateur_territoire_jalon.at(0)?.date_valeur_actuelle`, sinon `null`.

- [ ] **Step 4 : vérifier que les tests passent**

Run : `pnpm test:server:integration src/server/chantiers/__tests__/infrastructure/queries/GetIndicateursNonAJourQuery.integration.test.ts src/server/chantiers/__tests__/infrastructure/queries/GetTerritoiresNonAJourQuery.integration.test.ts`
Expected : PASS, les deux fichiers.

---

### Task 2 : PVA en cours d'Albert sur le dernier jalon

**Files :**
- Modify : `src/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery.ts:24, 39-53, 109-133`
- Modify : `src/server/albert/tools/getPvaEnCours.ts:3-4, 106-116`
- Test : `src/server/chantiers/__tests__/infrastructure/queries/GetPvaEnCoursQuery.integration.test.ts` (constante `JALON` l.7, test l.321-385, tous les appels à `execute`)
- Test : `src/server/albert/__tests__/tools/getPvaEnCours.unit.test.ts:17-23, 118-131`

**Interfaces :**
- Consumes : `derniereValeurSelect` (tâche 1).
- Produces : `GetPvaEnCoursQuery.execute(params: { chantierIds: string[]; territoireCodes: string[]; indicateurIds?: string[] }): Promise<LignePvaEnCours[]>`. Le paramètre `jalon` disparaît. `LignePvaEnCours` ne change pas de forme.

- [ ] **Step 1 : réécrire le test de la valeur d'avancement dans `GetPvaEnCoursQuery.integration.test.ts`**

Remplacer le test « donne la valeur d'avancement du jalon demandé et null sans ligne à ce jalon » par :

```ts
it(
  "donne la dernière valeur d'avancement connue, et null sans jalon",
  createIntegrationTest(async () => {
    // Given
    const auteur = await fixtures.utilisateur();
    const chantier = await seedChantier();
    const deuxJalons = await seedIndicateur({ chantierId: chantier.id });
    const jalonAncienSeul = await seedIndicateur({ chantierId: chantier.id });
    const sansJalon = await seedIndicateur({ chantierId: chantier.id });
    // Le jalon le plus ancien est inséré en premier : sans le tri, il serait renvoyé
    for (const [indicateurId, jalon, valeur, date] of [
      [deuxJalons.id, 2025, 30, "2025-06-01"],
      [deuxJalons.id, 2026, 41, "2026-03-01"],
      [jalonAncienSeul.id, 2025, 30, "2025-06-01"],
    ] as const) {
      await fixtures.indicateurTerritoireJalon({
        id: indicateurId,
        ...FINISTERE,
        jalon,
        valeur_actuelle: valeur,
        date_valeur_actuelle: new Date(date),
      });
    }
    for (const indicateur of [deuxJalons, jalonAncienSeul, sansJalon]) {
      await evenement({
        indicateurId: indicateur.id,
        type: "PROPOSITION_VALEUR_CREEE",
        ordre: 1,
        auteurId: auteur.id,
      });
    }

    // When
    const lignes = await query.execute({
      chantierIds: [chantier.id],
      territoireCodes: [FINISTERE.territoire_code],
    });

    // Then
    expect(
      lignes.map(({ indicateurId, valeurAvancement, dateValeurAvancement }) => ({
        indicateurId,
        valeurAvancement,
        dateValeurAvancement,
      })),
    ).toEqual(
      [
        { indicateurId: deuxJalons.id, valeurAvancement: 41, dateValeurAvancement: "2026-03-01" },
        { indicateurId: jalonAncienSeul.id, valeurAvancement: 30, dateValeurAvancement: "2025-06-01" },
        { indicateurId: sansJalon.id, valeurAvancement: null, dateValeurAvancement: null },
      ].sort((gauche, droite) => gauche.indicateurId.localeCompare(droite.indicateurId)),
    );
  }),
);
```

Dans tout le fichier, retirer `jalon: JALON` des appels à `query.execute`, puis supprimer la constante `JALON`.

- [ ] **Step 2 : adapter le test unitaire de l'outil**

Dans `getPvaEnCours.unit.test.ts`, renommer « interroge tous les territoires accessibles par défaut, au jalon par défaut » en « interroge tous les territoires accessibles par défaut ». Son assertion devient :

```ts
expect(getPvaEnCoursQuery.execute).toHaveBeenCalledWith({
  chantierIds: ["CH-012", "CH-018"],
  territoireCodes: ["NAT-FR", "REG-53", "DEPT-29"],
});
```

Supprimer la constante `JALON` (l.20-23) et les imports de `getAnneeDateDeBascule` et `configuration` (l.17-18), qui ne servent plus.

- [ ] **Step 3 : vérifier que les deux tests échouent**

Run : `pnpm test:server:integration src/server/chantiers/__tests__/infrastructure/queries/GetPvaEnCoursQuery.integration.test.ts`
Expected : FAIL sur « donne la dernière valeur d'avancement connue… ». Sans `jalon`, le `where` n'est plus filtré et le premier jalon inséré (2025, 30) est renvoyé au lieu de 41.

Run : `pnpm test:server:unit src/server/albert/__tests__/tools/getPvaEnCours.unit.test.ts`
Expected : FAIL sur « interroge tous les territoires accessibles par défaut », appel reçu avec un `jalon` en trop.

- [ ] **Step 4 : passer la requête et l'outil sur le dernier jalon**

- `GetPvaEnCoursQuery.ts` :
  - `includeEvenement` devient une constante (`satisfies Prisma.indicateur_territoire_valeur_evenementInclude`), avec `indicateur_territoire_jalon: derniereValeurSelect` (import depuis `./indicateurNonAJour`) ;
  - le type `Evenement` lit `typeof includeEvenement` ;
  - `execute` perd `jalon` ;
  - la doc de `valeurAvancement` (l.24) devient `/** Au dernier jalon : la dernière valeur connue. */`.
- `getPvaEnCours.ts` : supprimer le calcul de `jalon` (l.106-109) et son passage à `execute`, puis les imports de `configuration` et `getAnneeDateDeBascule` (l.3-4).

- [ ] **Step 5 : vérifier que les tests passent**

Run : `pnpm test:server:integration src/server/chantiers/__tests__/infrastructure/queries/GetPvaEnCoursQuery.integration.test.ts`
Expected : PASS.

Run : `pnpm test:server:unit src/server/albert/__tests__/tools/getPvaEnCours.unit.test.ts src/server/albert/__tests__/tools/sortiePvaEnCours.unit.test.ts src/server/albert/__tests__/tools/resumePvaEnCours.unit.test.ts`
Expected : PASS.

---

### Task 3 : mail hebdomadaire des PVA sur le dernier jalon

**Files :**
- Modify : `src/server/indicateur-territoire-valeur-evenement/infrastructure/PrismaIndicateurTerritoireValeurEvenementRepository.ts:397-415, 440-457`
- Test : `src/server/indicateur-territoire-valeur-evenement/__tests__/infrastructure/PrismaIndicateurTerritoireValeurEvenementRepository.integration.test.ts`, `describe("#recupererLesPropositionsEnCoursParChantierIds")` (l.1426-1962)

**Interfaces :**
- Produces : rien de nouveau. `PropositionValeurAvancementRapport` garde sa forme et son formatage.

- [ ] **Step 1 : réécrire les fixtures des quatre tests**

- « Doit récupérer les propositions en cours groupées par chantier et indicateur » : la ligne `REG-01` garde une VA mandat, mais divergente : `valeur_actuelle_mandat: 99`, `date_valeur_actuelle_mandat: new Date("2022-01-01")`, avec le commentaire `// déprécié : ignoré au profit du dernier jalon`. Ajouter deux jalons, le plus ancien en premier :

  ```ts
  for (const [jalon, valeur, date] of [
    [2023, 40, "2023-06-01"],
    [2024, 50.5, "2024-06-01"],
  ] as const) {
    await fixtures.indicateurTerritoireJalon({
      id: indicateur.id,
      territoire_code: "REG-01",
      maille: "REG",
      code_insee: "01",
      zone_id: "R01",
      jalon,
      valeur_actuelle: valeur,
      date_valeur_actuelle: new Date(date),
    });
  }
  ```

  Les assertions ne changent pas (`dateValeurAvancement: "01/06/2024"`, `valeurAvancementReference: "50.5"`).
- « Doit filtrer les propositions selon leur statut… » : retirer les colonnes mandat de `REG-02` et `REG-03`, et créer à la place un jalon 2024 par territoire, de même valeur et même date (100 et 200 au `2024-07-01`). Assertions inchangées.
- « Doit ne garder que le dernier événement par triplet… » : même chose pour `REG-03` (30 au `2024-01-01`). Assertions inchangées.
- « Doit exclure les propositions dont l'indicateur ou le chantier n'est pas publié » : retirer les colonnes mandat, sans jalon (aucune ligne attendue).

- [ ] **Step 2 : vérifier que le premier test échoue**

Run : `pnpm test:server:integration src/server/indicateur-territoire-valeur-evenement/__tests__/infrastructure/PrismaIndicateurTerritoireValeurEvenementRepository.integration.test.ts -t "recupererLesPropositionsEnCoursParChantierIds"`
Expected : FAIL sur les trois premiers tests (VA reçue `"99"` au lieu de `"50.5"`, et VA vide au lieu de `"200"` et `"30"`). PASS sur le test des non publiés.

- [ ] **Step 3 : lire le dernier jalon dans `recupererLesPropositionsEnCoursParChantierIds`**

- Dans le `select` de `indicateur_territoire`, remplacer `valeur_actuelle_mandat` et `date_valeur_actuelle_mandat` par `indicateur_territoire_jalon: { orderBy: { jalon: "desc" }, take: 1, select: { valeur_actuelle: true, date_valeur_actuelle: true } }`.
- Dans le mapping, lire `const derniereValeur = proposition.indicateur_territoire.indicateur_territoire_jalon.at(0);` et brancher `dateValeurAvancement` et `valeurAvancementReference` sur `derniereValeur?.date_valeur_actuelle` et `derniereValeur?.valeur_actuelle`. Le formatage existant ne change pas : `formaterDate(…, "DD/MM/YYYY")!`, entier tel quel sinon `toFixed(1)`, `""` sans valeur.

- [ ] **Step 4 : vérifier que les tests passent**

Run : `pnpm test:server:integration src/server/indicateur-territoire-valeur-evenement/__tests__/infrastructure/PrismaIndicateurTerritoireValeurEvenementRepository.integration.test.ts`
Expected : PASS, tout le fichier.

---

### Task 4 : vérification d'ensemble

**Files :** aucun nouveau.

- [ ] **Step 1 : vérifier qu'aucun fichier de production touché ne lit plus le mandat**

Run : `git grep -n "valeur_actuelle_mandat\|date_valeur_actuelle_mandat" -- src/server/chantiers/infrastructure/queries src/server/indicateur-territoire-valeur-evenement/infrastructure src/server/albert`
Expected : aucune ligne.

- [ ] **Step 2 : formater les fichiers modifiés**

Run : `pnpm exec prettier --write $(git diff --name-only -- src | sed 's#^apps/pilote-ppg/##')`
Expected : seuls les fichiers modifiés par les tâches 1 à 3 sont listés.

- [ ] **Step 3 : lint**

Run : `pnpm exec dotenv run -f .env.test -- pnpm lint`
Expected : oxlint, tsc et `format:check` sans erreur.

- [ ] **Step 4 : suite serveur complète**

Run : `pnpm test:server`
Expected : PASS, unitaires et intégration.

- [ ] **Step 5 : rendre la main sans commiter**

Résumer les fichiers modifiés et les résultats à Triko. Commit (`refactor(ppg): …`, sans ticket) et PR seulement à sa demande, empilement à décider avec lui.
