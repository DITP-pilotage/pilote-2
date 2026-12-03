# Rapport détaillé sur le jalon : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** le tri, le filtre d'alerte « taux non calculé » et la légende des cartes du rapport détaillé lisent le jalon au lieu du taux mandat (`avancement.global`).

**Architecture :** le tri change d'une ligne dans le use case. Le filtre par alertes, copié à l'identique dans l'accueil et le rapport détaillé, devient une méthode statique du domaine `Chantier`, à côté du compteur `recupererStatistiqueListeChantier`. Le hook de cartographie décide de la légende avec `valeurAnnuelle`, et le champ `valeur` disparaît.

**Tech Stack :** Next.js (pages router, `getServerSideProps`), TypeScript, Prisma, Vitest (projets `server-unit` et `server-integration`).

**Spec :** `apps/pilote-ppg/docs/superpowers/specs/2026-12-02-rapport-detaille-jalon-design.md`

Toutes les commandes se lancent depuis `apps/pilote-ppg`.

## Global Constraints

- Commits, commentaires, messages et textes en français.
- Nommage : vocabulaire métier en français, vocabulaire technique en anglais (`filterByAlertes`, `buildChantier`).
- Pas de variable d'un ou deux caractères (`chantier`, pas `c`).
- Dans les tests : `// Given`, `// When`, `// Then`, et `expect(result).toEqual([...])` plutôt que `toHaveLength` suivi d'accès par index. Pas d'autre commentaire, sauf pour signaler une donnée nécessaire au scénario.
- **Pas de commit** sans demande explicite de Triko. Ne pas lancer `pnpm eval`.
- Prettier uniquement sur les fichiers modifiés : `pnpm exec prettier --write <fichiers>`.
- Hors périmètre : supprimer `avancement.global` des contrats et des agrégateurs, la clé `global` des props `AvancementChantier`, `global.moyenne` et `global.date` de `rapport-detaille.tsx:284-294`, Prisma, dbt.

## Review Focus

1. **Accueil inchangé** : sans alerte sélectionnée, `filterByAlertes` rend le tableau reçu tel quel. L'accueil pagine ensuite avec `splice`, qui modifie ce tableau en place, ce qu'il faisait déjà. Le test « sans alerte » de la tâche 2 vérifie le comportement.
2. **Jalon sélectionné différent du jalon par défaut** (consultation d'une année passée) : le tri suit le jalon sélectionné, le filtre suit le jalon par défaut. C'est couvert par le test du tri (tâche 1) et le test « taux non calculé » (tâche 2).
3. **Chantier sans taux au jalon sélectionné** : il reste en fin de liste, en tri croissant comme en tri décroissant (tâche 1, deux tests).
4. **Plusieurs alertes cochées** : la liste contient les chantiers en alerte pour au moins l'une d'elles, comme avant l'extraction (tâche 2, test « plusieurs alertes »).
5. **Légende, territoire non applicable** : sa ligne `chantier_territoire` est exclue par la requête, donc `valeurAnnuelle` vaut `null` et l'item « non renseignée » s'affiche, comme aujourd'hui avec `valeur`. Le comportement du rapport détaillé ne change pas ici. Ce point n'est pas testé : les hooks de cartographie n'ont pas de tests.

---

### Task 1 : tri « avancement » sur le jalon sélectionné

**Files :**

- Modify : `src/server/chantiers/usecases/RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2.ts:76-79`
- Test (create) : `src/server/chantiers/__tests__/usecases/RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2.integration.test.ts`

**Interfaces :**

- Consumes : `getContainer("chantiers").resolve("recupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2").run(habilitations, profil, territoireCode, mailleChantier, ministères, mapAxe, filtres, sorting, jalon, jalonParDefaut)`, les fixtures `chantierIdentite`, `chantierTerritoire` et `chantierTerritoireJalon` (`@/test/fixtures`), et `createIntegrationTest` (`@/test/createIntegrationTest`).
- Produces : rien pour les autres tâches.

- [ ] **Step 0 : installer les dépendances du worktree**

Run : `pnpm install` à la racine du monorepo, puis `pnpm exec prisma generate` dans `apps/pilote-ppg`.
Expected : `node_modules` présent, client Prisma généré.

- [ ] **Step 1 : écrire le test d'intégration**

Données du scénario (jalon par défaut 2026, jalon sélectionné 2025, territoire `DEPT-87`). Les trois sources de taux sont rangées dans des ordres différents :

| Chantier   | mandat | jalon 2026 (défaut) | jalon 2025 (sélectionné) |
| ---------- | ------ | ------------------- | ------------------------ |
| `CH-TRI-A` | 10     | 90                  | 50                       |
| `CH-TRI-B` | 90     | 10                  | 20                       |
| `CH-TRI-C` | 50     | 50                  | 80                       |
| `CH-TRI-D` | 5      | 5                   | `null`                   |

Chaque chantier :

- `chantierIdentite({ id, ministeres: ["1009"], est_territorialise: true })` ;
- une ligne `NAT-FR` (`maille: "NAT"`, `zone_id: "FRANCE"`, `code_insee: "FR"`, `est_applicable: true`), car le presenter lève une erreur sans maille nationale ;
- une ligne `DEPT-87` (`maille: "DEPT"`, `zone_id: "D87"`, `code_insee: "87"`, `est_applicable: true`, `taux_avancement_mandat`) ;
- deux `chantierTerritoireJalon` sur `DEPT-87` (`maille: "DEPT"`, `code_insee: "87"`, `zone_id: "D87"`), jalons 2026 et 2025.

Appel :

- profil `ProfilEnum.DITP_ADMIN` (non territorial) ;
- habilitations dont `lecture` vaut `{ chantiers: [les 4 ids], territoires: ["NAT-FR", "DEPT-87"], périmètres: [] }`, les autres scopes étant vides ;
- `territoireCode` `"DEPT-87"`, `mailleChantier` `"departementale"`, `ministères` `[]`, `mapAxe` `new Map()` ;
- filtres de `PrismaChantierRepository.integration.test.ts:1771` (`perimetres: []`, `axes: []`, `statut: []`, `meteos: []`, `territorialisation: []`, `estBarometre: false`, `valeurDeLaRecherche: ""`) ;
- `jalon` 2025, `jalonParDefaut` 2026.

```ts
describe("RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2", () => {
  describe("tri par avancement", () => {
    it(
      "trie sur le taux du jalon sélectionné, sans taux en dernier",
      createIntegrationTest(async () => {
        // Given : semerChantiers() (tableau ci-dessus)
        // When
        const result = await run({ id: "avancement", desc: false });
        // Then
        expect(result.map((chantier) => chantier.id)).toEqual([
          "CH-TRI-B",
          "CH-TRI-A",
          "CH-TRI-C",
          "CH-TRI-D",
        ]);
      }),
    );

    it(
      "trie par taux décroissant du jalon sélectionné, sans taux toujours en dernier",
      createIntegrationTest(async () => {
        // When
        const result = await run({ id: "avancement", desc: true });
        // Then
        expect(result.map((chantier) => chantier.id)).toEqual([
          "CH-TRI-C",
          "CH-TRI-A",
          "CH-TRI-B",
          "CH-TRI-D",
        ]);
      }),
    );
  });
});
```

`semerChantiers()` et `run(sorting)` sont des helpers locaux au fichier.

- [ ] **Step 2 : lancer le test et constater l'échec**

Run : `pnpm exec vitest run --project server-integration src/server/chantiers/__tests__/usecases/RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2.integration.test.ts`
Expected : les deux tests échouent, car l'ordre suit le mandat (`D, A, C, B` en croissant).

- [ ] **Step 3 : trier sur `avancement.annuel`**

Dans `appliquerTri`, cas `"avancement"` : lire `chantierX.mailles[mailleChantier][territoireCode].avancement.annuel` au lieu de `.global`. Le reste du comparateur ne bouge pas.

- [ ] **Step 4 : relancer le test**

Même commande. Expected : PASS (2 tests).

- [ ] **Step 5 : pas de commit** (à faire seulement à la demande de Triko).

---

### Task 2 : filtre par alertes mis en commun, sur le jalon par défaut

**Files :**

- Modify : `src/server/chantiers/domain/Chantier.ts` (ajout d'une méthode statique)
- Modify : `src/pages/accueil/chantier/[territoireCode]/rapport-detaille.tsx:176-213`
- Modify : `src/pages/accueil/chantier/[territoireCode]/index.tsx:159-196` (environ)
- Test (create) : `src/server/chantiers/__tests__/domain/Chantier.unit.test.ts`

**Interfaces :**

- Consumes : `TYPES_ALERTE_CHANTIER` et `TypeAlerteChantier` (`@/server/chantiers/app/contrats/TypeAlerteChantier`), `Chantier.recupererStatistiqueListeChantier`, `ChantierRapportDetailleContrat` et `ChantierAccueilContratV2`.
- Produces :

```ts
static filterByAlertes<
  T extends ChantierRapportDetailleContrat | ChantierAccueilContratV2,
>(
  chantiers: T[],
  filtresAlertes: Record<TypeAlerteChantier, boolean>,
  mailleChantier: Maille,
  territoireCode: string,
): T[]
```

- [ ] **Step 1 : écrire les tests unitaires**

Constructeur local `buildChantier({ id, cibleAttendu, aUnTauxAvancementDepartemental, territoire })`. Il rend un `ChantierRapportDetailleContrat` complet, qui n'est en alerte pour rien par défaut :

- `cibleAttendu: false`, `aUnTauxAvancementDepartemental: true` ;
- dans `mailles.departementale["DEPT-87"]` : `météo: "SOLEIL"`, `tendance: null`, `ecart: { annuel: null, jalonParDefaut: null }`, `avancement: { global: null, annuel: null, jalonParDefaut: null }`, `aUnePropositionsValeurAvancement: false` ;
- tous les autres champs à `null`, `[]` ou `false`.

`territoire` surcharge les données de `DEPT-87`. Une constante `aucuneAlerte: Record<TypeAlerteChantier, boolean>` met tout à `false`.

```ts
describe("Chantier.filterByAlertes", () => {
  it("retient sur « taux non calculé » le chantier sans taux au jalon par défaut, même avec un taux mandat", () => {
    // Given
    const chantiers = [
      buildChantier({
        id: "CH-SANS-JALON",
        cibleAttendu: true,
        territoire: {
          avancement: { global: 40, annuel: 40, jalonParDefaut: null },
        },
      }),
      buildChantier({
        id: "CH-SANS-MANDAT",
        cibleAttendu: true,
        territoire: {
          avancement: { global: null, annuel: null, jalonParDefaut: 30 },
        },
      }),
    ];
    // When
    const result = Chantier.filterByAlertes(
      chantiers,
      { ...aucuneAlerte, estEnAlerteTauxAvancementNonCalculé: true },
      "departementale",
      "DEPT-87",
    );
    // Then
    expect(result.map((chantier) => chantier.id)).toEqual(["CH-SANS-JALON"]);
  });

  it("pour chaque alerte, retient autant de chantiers que le compteur", () => {
    // Given : un chantier par alerte, plus un chantier sans alerte
    //   CH-ECART : ecart.jalonParDefaut -15
    //   CH-BAISSE : tendance "BAISSE"
    //   CH-NON-CALCULE : cibleAttendu true, avancement.jalonParDefaut null
    //   CH-SANS-DEPT : cibleAttendu true, aUnTauxAvancementDepartemental false, avancement.jalonParDefaut 50
    //   CH-METEO : météo "NON_RENSEIGNEE"
    //   CH-PVA : aUnePropositionsValeurAvancement true
    //   CH-OK : aucune surcharge
    // When
    const nombreParAlerte = Object.fromEntries(
      TYPES_ALERTE_CHANTIER.map((typeAlerte) => [
        typeAlerte,
        Chantier.filterByAlertes(
          chantiers,
          { ...aucuneAlerte, [typeAlerte]: true },
          "departementale",
          "DEPT-87",
        ).length,
      ]),
    );
    // Then
    const { filtresComptesCalculés } =
      Chantier.recupererStatistiqueListeChantier(
        chantiers,
        "departementale",
        "DEPT-87",
      );
    expect(nombreParAlerte).toEqual(filtresComptesCalculés);
    expect(filtresComptesCalculés).toEqual({
      estEnAlerteÉcart: 1,
      estEnAlerteBaisse: 1,
      estEnAlerteTauxAvancementNonCalculé: 1,
      estEnAlerteAbscenceTauxAvancementDepartemental: 1,
      estEnAlerteMétéoNonRenseignée: 1,
      estEnAlertePossedePropositionsValeurAvancement: 1,
    });
  });

  it("avec plusieurs alertes, retient les chantiers en alerte pour au moins l'une d'elles", () => {
    // Given : mêmes chantiers que le test précédent (helper partagé)
    // When : estEnAlerteÉcart et estEnAlerteBaisse
    // Then
    expect(result.map((chantier) => chantier.id)).toEqual([
      "CH-ECART",
      "CH-BAISSE",
    ]);
  });

  it("sans alerte sélectionnée, rend tous les chantiers", () => {
    // When : aucuneAlerte
    // Then
    expect(result).toEqual(chantiers);
  });
});
```

Les chantiers du deuxième test sont construits par un helper `buildChantiersUneAlerteChacun()`, réutilisé par les deux derniers tests, dans l'ordre de la liste ci-dessus.

- [ ] **Step 2 : lancer les tests et constater l'échec**

Run : `pnpm exec vitest run --project server-unit src/server/chantiers/__tests__/domain/Chantier.unit.test.ts`
Expected : FAIL, `Chantier.filterByAlertes is not a function`.

- [ ] **Step 3 : implémenter `Chantier.filterByAlertes`**

On reprend le bloc de `rapport-detaille.tsx:176-213`, à une différence près : l'alerte « taux non calculé » lit `avancement.jalonParDefaut`. Sans alerte sélectionnée (toutes à `false`), la méthode rend `chantiers` tel quel. Sinon, elle garde un chantier dès qu'il est en alerte pour l'une des alertes sélectionnées, avec les mêmes prédicats `Alerte.*` et les mêmes champs que le compteur.

- [ ] **Step 4 : relancer les tests**

Même commande. Expected : PASS (4 tests).

- [ ] **Step 5 : brancher les deux pages**

- `rapport-detaille.tsx` : `const chantiersAvecAlertes = Chantier.filterByAlertes(chantiers, filtresAlertes, mailleChantier, territoireCode);`. `Chantier` est déjà importé. Retirer l'import `Alerte` s'il ne sert plus.
- `index.tsx` : même remplacement. Le compteur et `chantierIdsSansFiltrageAlertes` restent calculés avant, sur `chantiers`. Retirer l'import `Alerte` s'il ne sert plus.
- `filtresAlertes` reste construit comme aujourd'hui dans chaque page. Son type littéral est compatible avec `Record<TypeAlerteChantier, boolean>`.

- [ ] **Step 6 : vérifier les types**

Run : `pnpm lint:tsc`
Expected : aucune erreur.

- [ ] **Step 7 : pas de commit.**

---

### Task 3 : légende des cartes sur `valeurAnnuelle`, suppression de `valeur`

**Files :**

- Modify : `src/client/components/_commons/Cartographie/CartographieAvancement/useCartographieAvancement.tsx:67`
- Modify : `src/client/components/_commons/Cartographie/CartographieAvancement/CartographieAvancement.interface.ts:2`
- Modify : `src/server/chantiers/app/contrats/AvancementsStatistiquesAccueilContrat.ts:10`
- Modify : `src/pages/accueil/chantier/[territoireCode]/rapport-detaille.tsx:415` et `:427`
- Modify : `src/server/fiche-conducteur/infrastructure/handlers/FicheConducteurHandler.ts:139`

**Interfaces :**

- Consumes : rien des tâches précédentes.
- Produces : `CartographieDonnéesAvancement` et `AvancementsGlobauxTerritoriauxMoyensContrat` deviennent `{ valeurAnnuelle: number | null; territoireCode: string; estApplicable: boolean | null }[]`.

- [ ] **Step 1 : modifier le hook**

`tousNonNull` devient `données.every((donnée) => donnée.valeurAnnuelle !== null)`.

- [ ] **Step 2 : retirer `valeur`**

On le retire des deux types, puis des trois producteurs. Dans `rapport-detaille.tsx`, ce sont les lignes `valeur: territoire.repartition.avancements.global.moyenne` et `valeur: territoire.avancement.global`. Dans `FicheConducteurHandler.ts`, c'est `valeur: null`.

- [ ] **Step 3 : vérifier les types**

Run : `pnpm lint:tsc`
Expected : aucune erreur. S'il en reste une, un lecteur de `valeur` a été oublié : le corriger de la même façon.

- [ ] **Step 4 : pas de commit.**

Pas de test : les hooks de cartographie n'en ont aucun (choix de la spec).

---

### Task 4 : vérification finale

- [ ] **Step 1 : formater les fichiers modifiés**

Run : `pnpm exec prettier --write` sur les fichiers des tâches 1 à 3, sans dossier.

- [ ] **Step 2 : lint complet**

Run : `pnpm lint`
Expected : oxlint, tsc et `format:check` passent.

- [ ] **Step 3 : tests concernés**

Run :

- `pnpm exec vitest run --project server-unit src/server/chantiers src/shared/alerte`
- `pnpm exec vitest run --project server-integration src/server/chantiers/__tests__/usecases src/server/fiche-conducteur`

Expected : PASS. Un échec préexistant connu, sans lien avec la PR : `MinistèreSQLRepository.integration.test.ts`. Le signaler, ne pas le corriger.

- [ ] **Step 4 : plus aucune lecture du mandat dans le tri, le filtre et la légende**

Run : `grep -n "avancement.global\|avancements.global" src/server/chantiers/usecases/RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2.ts "src/pages/accueil/chantier/[territoireCode]/rapport-detaille.tsx" "src/pages/accueil/chantier/[territoireCode]/index.tsx"`
Expected : seules restent les lignes de `rapport-detaille.tsx:284-294` (`global.moyenne` et `global.date` du bloc d'avancement, réservés à la PR 8).
