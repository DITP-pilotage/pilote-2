# PVA en cours dans l'assistant — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter à l'assistant IA de pilote-ppg l'outil `get_propositions_en_cours`, qui résume au modèle les PVA en attente de décision du périmètre de l'utilisateur et affiche leur détail dans un tableau sous la réponse.

**Architecture:** Une requête Prisma (`GetPvaEnCoursQuery`) lit les flux de PVA en cours ; l'outil résout les accès avec le socle des indicateurs à compléter, construit un résumé (seul transmis au modèle via `toModelOutput`) et un détail (affiché par `TableauPvaEnCours`). `get_chantiers_signales` ajoute une consigne de suite vers le détail des PVA quand un chantier ressort pour une PVA ; le prompt système et trois descriptions d'outils sont recadrés pour l'aiguillage.

**Tech Stack:** Next.js (pages router), TypeScript, Prisma, Vercel AI SDK (`tool`, `toModelOutput`), Zod, TanStack Table (`createDataTableHook`), Vitest, Evalite.

**Spec:** `apps/pilote-ppg/docs/superpowers/specs/2026-11-30-albert-pva-en-cours-design.md` (lire en entier avant toute tâche).

## Global Constraints

- Tout se passe dans `apps/pilote-ppg` ; chemins ci-dessous relatifs à ce dossier.
- Nommage : vocabulaire métier en français (`pva`, `territoire`, `indicateur`, `resume`…), vocabulaire technique en anglais (`get`, `build`, `map`, `table`…). Textes affichés, commentaires et messages d'erreur en français.
- Les auteurs ne sont **jamais** transmis au modèle : ni dans le résumé, ni dans une consigne, ni dans la sortie de `toModelOutput`.
- PVA en cours = flux indicateur × territoire × `date_valeur` dont le dernier événement `PROPOSITION_VALEUR_*` (tri `ordre` desc) est `PROPOSITION_VALEUR_CREEE`, `PROPOSITION_VALEUR_MODIFIEE` ou `PROPOSITION_VALEUR_ACCUSEE_RECEPTION` ; filtres `indicateur_territoire.est_applicable = true`, indicateur et chantier `PUBLIE`.
- Valeur actuelle : `indicateur_territoire_jalon.valeur_actuelle` / `date_valeur_actuelle` au jalon `getAnneeDateDeBascule(new Date(), configuration().dateBasculeAffichageValeursAnneePrecedente)`. Jamais `valeur_actuelle_mandat` ni `date_valeur_actuelle_mandat` (dépréciés).
- Information absente affichée « Non renseigné » ou « Non renseignée » selon le genre.
- Tests : `expect(result).toEqual([...])` plutôt que `toHaveLength` + index ; pas de commentaire hors `// Given`, `// When`, `// Then` ; pas de variable d'un ou deux caractères ; `$Enums` de `@prisma/client` pour les énumérations.
- Commandes : tests ciblés `pnpm vitest run <fichier>` pour l'unitaire, `pnpm test:server:integration <fichier>` pour l'intégration ; `pnpm exec prettier --write <fichiers modifiés>` (jamais un dossier) ; `pnpm lint` avant la fin.
- La base de test (`localhost:7433`) sert aussi aux evals : ne pas lancer de tests d'intégration pendant un passage d'evals. Le passage de référence tourne depuis le 2026-11-30 : avant le premier test d'intégration (tâche 1, step 2), vérifier qu'il est fini (`../../.superpowers/evals/avant/avancement.txt` compte 11 lignes).
- Commits : **locaux uniquement, sans push, et seulement si Triko les a autorisés pour cette exécution** ; sinon laisser les changements non commités. Format `feat(PIL-2031): description en français`, suivi de la ligne `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Evals : ne pas modifier les fichiers d'eval existants avant la tâche 9 (comparaison avant/après à fichiers égaux).

## Review Focus

1. **Accusé de réception** : la ligne montre la valeur, le motif, la source, l'auteur et la date du dernier `CREEE`/`MODIFIEE`, pas ceux de l'accusé (dont le motif est celui de la direction de projet). → test d'intégration en tâche 1.
2. **Flux plus ancien encore en cours** : sur un même indicateur × territoire, une date de valeur refusée et une autre en cours donnent une ligne, celle en cours. → test d'intégration en tâche 1.
3. **Aucune ligne au jalon par défaut** : valeur actuelle `null` → « Non renseignée » dans le tableau, pas « 0 » ni une cellule vide. → test en tâche 5.
4. **Historique rejoué** : une conversation reprise renvoie au modèle la sortie de `get_propositions_en_cours` passée par `toModelOutput` ; ni `detail` ni auteur ne doivent y figurer. → test en tâche 2.
5. **Demande sans les PVA** : une liste de catégories qui exclut les PVA ne fait jamais apparaître la consigne (la requête ne renvoie que les catégories interrogées). → second test de la tâche 6.

---

### Task 1: Requête `GetPvaEnCoursQuery`

**Files:**
- Create: `src/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery.ts`
- Modify: `src/server/chantiers/module.ts` (import, type du cradle, liste `exports`, `register`, à côté de `getIndicateursNonAJourQuery`)
- Test: `src/server/chantiers/__tests__/infrastructure/queries/GetPvaEnCoursQuery.integration.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type EtatPva = "EN_ATTENTE" | "RECEPTION_ACCUSEE";
  export type LignePvaEnCours = {
    chantierId: string; chantierNom: string;
    indicateurId: string; indicateurNom: string; unite: string | null;
    maille: $Enums.Maille; territoireCode: string; territoireNomAffiche: string;
    valeurActuelle: number | null; dateValeurActuelle: string | null;
    valeurProposee: number; dateValeurProposee: string; dateProposition: string;
    etat: EtatPva; dateReceptionAccusee: string | null;
    motif: string | null; sourceDonneeEtMethodeCalcul: string | null;
    auteur: string | null;
  };
  export class GetPvaEnCoursQuery {
    constructor(deps: Inject<"prisma">);
    execute(params: { chantierIds: string[]; territoireCodes: string[]; indicateurIds?: string[]; jalon: number }): Promise<LignePvaEnCours[]>;
  }
  ```
  Dates en ISO `YYYY-MM-DD` (`toISODate` de `@/server/app/domain/Dates`) ; `auteur` = `` `${prenom} ${nom}` `` de l'auteur du dernier `CREEE`/`MODIFIEE` ; `motif` et `sourceDonneeEtMethodeCalcul` lus dans `donnees_complementaires.motif` et `donnees_complementaires.source_donnee_methode_calcul` du même événement, chaîne vide → `null`.
  Dans le cradle du module `chantiers` : `getPvaEnCoursQuery`.

- [ ] **Step 1: Écrire les tests d'intégration qui échouent**

Sur le modèle de `GetIndicateursNonAJourQuery.integration.test.ts` (`createIntegrationTest`, `fixtures.chantierIdentite`, `chantierTerritoire`, `indicateurIdentite`, `indicateurTerritoire`, `indicateurTerritoireJalon`, `indicateurTerritoireValeurEvenement`, `utilisateur`). Cas :
- `renvoie les PVA créées, modifiées ou dont la réception est accusée` : trois indicateurs sur DEPT-29, un par type → trois lignes, `etat` `EN_ATTENTE`, `EN_ATTENTE`, `RECEPTION_ACCUSEE`.
- `exclut les PVA acceptées, refusées, supprimées ou ignorées` : un flux par type (`ACCEPTEE`, `ACCEPTEE_AVEC_MODIFICATION`, `REFUSEE`, `SUPPRIMEE`, `IGNOREE_VALEUR_MODIFIEE`, `IGNOREE_VALEUR_HISTORISEE`), chacun précédé d'un `CREEE` → `[]`.
- `reprend le contenu de la proposition quand la réception est accusée` : `CREEE` (ordre 1, valeur 44, motif « Trois structures oubliées », source « Liste préfectorale », auteur Marie Dupont, `date_creation` 2026-04-02) puis `ACCUSEE_RECEPTION` (ordre 2, motif « Bien reçu », auteur de la direction de projet, `date_creation` 2026-04-10) → `toEqual([expect.objectContaining({ valeurProposee: 44, motif: "Trois structures oubliées", sourceDonneeEtMethodeCalcul: "Liste préfectorale", auteur: "Marie Dupont", dateProposition: "2026-04-02", etat: "RECEPTION_ACCUSEE", dateReceptionAccusee: "2026-04-10" })])`.
- `garde le flux en cours quand une autre date de valeur du même indicateur est refusée` : `date_valeur` 2025-12-01 `CREEE` puis `REFUSEE` ; `date_valeur` 2026-03-01 `CREEE` → une ligne, `dateValeurProposee: "2026-03-01"`.
- `donne la valeur actuelle du jalon demandé et null sans ligne à ce jalon` : `indicateurTerritoireJalon` au jalon passé (valeur 41, date 2025-12-01) et une seconde PVA sans ligne de jalon → `valeurActuelle: 41, dateValeurActuelle: "2025-12-01"` puis `valeurActuelle: null, dateValeurActuelle: null`.
- `exclut les indicateurs non applicables, non publiés et les chantiers non publiés`.
- `filtre par chantier, territoire et indicateur`.
- `renvoie null pour un motif ou une source absents` : `donnees_complementaires` sans `source_donnee_methode_calcul` → `sourceDonneeEtMethodeCalcul: null`.

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `pnpm test:server:integration src/server/chantiers/__tests__/infrastructure/queries/GetPvaEnCoursQuery.integration.test.ts`
Expected: FAIL, module `GetPvaEnCoursQuery` introuvable.

- [ ] **Step 3: Implémenter `GetPvaEnCoursQuery.execute`**

Approche suggérée, sans SQL brut : `indicateur_territoire_valeur_evenement.findMany` sur les types `PROPOSITION_VALEUR_*`, filtré par la relation `indicateur_territoire` (`indicateursPubliesWhere(params)` de `./indicateurNonAJour` et `est_applicable: true`), comme `recupererLesPropositionsEnCoursParChantierIds` (`PrismaIndicateurTerritoireValeurEvenementRepository.ts`) ; sélection de l'auteur, de l'identité de l'indicateur et du chantier, du `territoire.nom_affiche` et de `indicateur_territoire_jalon` filtré sur `jalon`. Puis regroupement par flux en TypeScript : dernier événement par `ordre` desc → en cours ou non ; contenu = dernier `CREEE`/`MODIFIEE` du flux. Tri du résultat : chantier, indicateur, territoire, `dateValeurProposee`. Enregistrer la classe dans `module.ts` (`asModuleClass`) et l'ajouter aux `exports`.

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: même commande qu'au step 2.
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add src/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery.ts src/server/chantiers/module.ts src/server/chantiers/__tests__/infrastructure/queries/GetPvaEnCoursQuery.integration.test.ts
git commit -m "feat(PIL-2031): requête des PVA en cours"
```

---

### Task 2: Résumé et sortie de l'outil

**Files:**
- Create: `src/server/albert/tools/resumePvaEnCours.ts`
- Create: `src/server/albert/tools/sortiePvaEnCours.ts` (sans dépendance serveur : l'interface l'importe)
- Test: `src/server/albert/__tests__/tools/resumePvaEnCours.unit.test.ts`
- Test: `src/server/albert/__tests__/tools/sortiePvaEnCours.unit.test.ts`

**Interfaces:**
- Consumes: `LignePvaEnCours`, `EtatPva` (tâche 1) ; `NombresParMaille` de `resumeIndicateursACompleter.ts` ; `libelleMaille` de `libelles.ts` ; `ChampsAcces` de `socleValeursIndicateurs.ts`.
- Produces:
  ```ts
  // resumePvaEnCours.ts
  export type IndicateurPvaResume = { indicateur: string } & NombresParMaille;
  export type ChantierPvaResume = { chantier: string; nombre_pva: number; indicateurs: IndicateurPvaResume[] };
  export type ResumePvaEnCours = {
    perimetre: string; nombre_pva: number; dont_reception_accusee: number;
    chantiers: ChantierPvaResume[]; sans_pva_en_cours?: string[];
  };
  export function resumerPvaEnCours(params: {
    lignes: LignePvaEnCours[]; mailles: $Enums.Maille[]; perimetre: string;
    unSeulTerritoire: boolean; demandesExplicites: string[];
  }): ResumePvaEnCours;

  // sortiePvaEnCours.ts
  export type LignePvaDetail = { chantier_id; chantier_nom; indicateur_id; indicateur_nom; unite; maille; territoire_code; territoire_nom_affiche; valeur_actuelle; date_valeur_actuelle; valeur_proposee; date_valeur_proposee; date_proposition; etat: EtatPva; date_reception_accusee; motif; source_donnee_et_methode_calcul; auteur }; // mêmes types que LignePvaEnCours, en snake_case
  export type DetailPvaEnCours = { perimetre: string; lignes: LignePvaDetail[] };
  export type GetPvaEnCoursOutput = (ChampsAcces & { resume: ResumePvaEnCours; detail: DetailPvaEnCours }) | ChampsAcces;
  export function versLignePvaDetail(ligne: LignePvaEnCours): LignePvaDetail;
  export function pvaEnCoursVersModele({ output }: { output: GetPvaEnCoursOutput }): { type: "json"; value: JSONValue };
  export const CONSIGNE_TABLEAU_PVA: string;
  ```
  `sortiePvaEnCours.ts` n'importe que des types côté serveur (comme `sortieIndicateursACompleter.ts`) ; `EtatPva` y est importé en `import type`.

- [ ] **Step 1: Écrire les tests unitaires qui échouent**

`resumePvaEnCours.unit.test.ts` :
- `compte les PVA au total, par chantier et dont la réception est accusée` : 3 lignes (CH-012 : IND-245 DEPT-29 en attente, IND-245 DEPT-35 accusée ; CH-047 : IND-901 REG-53 en attente), mailles `["REG", "DEPT"]` → `nombre_pva: 3`, `dont_reception_accusee: 1`, chantiers `[{ chantier: "CH-012 · …", nombre_pva: 2, indicateurs: [{ indicateur: "IND-245 · …", régionale: 0, départementale: 2 }] }, { chantier: "CH-047 · …", nombre_pva: 1, … }]`.
- `compte des PVA et non des territoires par maille` : deux flux en cours sur IND-245 × DEPT-29 (deux dates de valeur) → `départementale: 2`.
- `omet les nombres par maille sur un seul territoire interrogé` : `unSeulTerritoire: true` → `indicateurs: [{ indicateur: "IND-245 · …" }]`.
- `signale les chantiers ou indicateurs demandés sans PVA en cours` : `demandesExplicites: ["CH-012", "CH-018"]` → `sans_pva_en_cours: ["CH-018"]`.
- `n'a pas de clé sans_pva_en_cours quand toutes les demandes ont une PVA`.

`sortiePvaEnCours.unit.test.ts` :
- `retire le détail et ajoute la consigne de tableau` : sortie avec 1 ligne → `value` sans clé `detail`, avec `consigne: CONSIGNE_TABLEAU_PVA`.
- `ne transmet aucune donnée d'auteur au modèle` : `JSON.stringify(value)` ne contient ni `"Marie Dupont"` ni `"auteur"`.
- `renvoie les champs d'accès tels quels sans données` : `{ acces_refuse: true }` → `value` `{ acces_refuse: true }`.
- `n'ajoute pas de consigne de tableau sans PVA`.

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `pnpm vitest run src/server/albert/__tests__/tools/resumePvaEnCours.unit.test.ts src/server/albert/__tests__/tools/sortiePvaEnCours.unit.test.ts`
Expected: FAIL, modules introuvables.

- [ ] **Step 3: Implémenter `resumerPvaEnCours`, `versLignePvaDetail`, `pvaEnCoursVersModele`**

Libellés « CH-012 · Nom » et « IND-245 · Nom » comme `resumeIndicateursACompleter.ts` ; tri par identifiant avec `comparer` de `indicateursACompleter.ts` ; clés de maille via `libelleMaille`, une clé par maille de `mailles`, à 0 comprise. `CONSIGNE_TABLEAU_PVA` : « Le détail de chaque proposition (valeurs, dates, motif, source, auteur) est affiché dans un tableau sous ta réponse. Termine ta réponse par une phrase qui y renvoie. »

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: même commande qu'au step 2.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/albert/tools/resumePvaEnCours.ts src/server/albert/tools/sortiePvaEnCours.ts src/server/albert/__tests__/tools/resumePvaEnCours.unit.test.ts src/server/albert/__tests__/tools/sortiePvaEnCours.unit.test.ts
git commit -m "feat(PIL-2031): résumé et sortie des PVA en cours pour le modèle"
```

---

### Task 3: Outil `get_propositions_en_cours` et câblage serveur

**Files:**
- Create: `src/server/albert/tools/getPvaEnCours.ts`
- Modify: `src/server/albert/module.ts` (cradle + `register`, comme `createGetIndicateursACompleterTool`)
- Modify: `src/server/albert/AssistantIA.ts` (entrée `get_propositions_en_cours` après `get_indicateurs_a_completer`)
- Modify: `src/server/albert/PiloteUIMessage.ts` (entrée `get_propositions_en_cours` dans `PiloteUITools`)
- Test: `src/server/albert/__tests__/tools/getPvaEnCours.unit.test.ts`

**Interfaces:**
- Consumes: `GetPvaEnCoursQuery` (tâche 1) ; `resumerPvaEnCours`, `versLignePvaDetail`, `pvaEnCoursVersModele`, `GetPvaEnCoursOutput` (tâche 2) ; `chantierIdsIndicateursSchema`, `indicateurIdsSchema`, `perimetreIndicateursSchema`, `resoudreAccesIndicateurs`, `CONSIGNE_ACCES_REFUSE` (`socleValeursIndicateurs.ts`) ; `GetIndicateursIdentiteQuery`, `GetTerritoiresIdentiteQuery`, `TerritoireResolver`.
- Produces:
  ```ts
  export const getPvaEnCoursInputSchema: z.ZodObject<{ chantier_ids; indicateur_ids; perimetre }>;
  export function createGetPvaEnCoursTool(deps: {
    getPvaEnCoursQuery: GetPvaEnCoursQuery;
    getIndicateursIdentiteQuery: GetIndicateursIdentiteQuery;
    getTerritoiresIdentiteQuery: GetTerritoiresIdentiteQuery;
    territoireResolver: TerritoireResolver;
  }): (acces: { territoiresAccessibles: string[]; chantiersAccessibles: string[] }) => Tool;
  ```
  Nom de l'outil dans la ToolSet : `get_propositions_en_cours`.

- [ ] **Step 1: Écrire les tests unitaires qui échouent**

Sur le modèle de `getIndicateursACompleter.unit.test.ts` (mocks `vitest-mock-extended`, `buildTool`). Cas :
- `interroge tous les territoires accessibles par défaut, au jalon par défaut` : `execute({})` → `getPvaEnCoursQuery.execute` appelé avec `jalon: JALON` et les territoires accessibles résolus.
- `renvoie le résumé et le détail` : 2 lignes → `resume.nombre_pva: 2`, `detail.lignes` en snake_case, `detail.perimetre: "tous vos territoires"`.
- `refuse un territoire inaccessible sans interroger la requête` → `{ acces_refuse: true }`, requête non appelée.
- `signale les chantiers non accessibles` → `chantiers_non_accessibles: ["CH-099"]`.
- `liste les chantiers demandés sans PVA en cours` : `chantier_ids: ["CH-012", "CH-018"]`, lignes sur CH-012 seulement → `resume.sans_pva_en_cours: ["CH-018"]`.
- `n'a pas de nombres par maille sur un seul territoire` : `perimetre: { type: "SELECTION", territoire_codes: ["DEPT-29"] }`.
- `branche toModelOutput sur pvaEnCoursVersModele` : `tool.toModelOutput` est `pvaEnCoursVersModele`.
- `décrit l'aiguillage des PVA` : la description contient « en attente de décision », « get_chantiers_signales », « get_historique_indicateur », « consulter_centre_aide », « tu ne les reçois pas ».

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `pnpm vitest run src/server/albert/__tests__/tools/getPvaEnCours.unit.test.ts`
Expected: FAIL, module introuvable.

- [ ] **Step 3: Implémenter `createGetPvaEnCoursTool`**

Même déroulé que `createGetIndicateursACompleterTool`, sans clarification ni motifs : `resoudreAccesIndicateurs` → requête (avec `jalon`) et `getTerritoiresIdentiteQuery.execute()` en parallèle → `{ resume, detail, ...acces.champsAcces }`. Reprendre `libellePerimetre` et `maillesDesTerritoires` de `getIndicateursACompleter.ts` en les exportant de ce fichier (ou en les déplaçant dans `socleValeursIndicateurs.ts`) plutôt que de les dupliquer. `unSeulTerritoire` = `acces.territoireCodes.length === 1`. Description : couvrir chaque point de la section « 2. Outil `get_propositions_en_cours` → Description » de la spec, en reprenant `CONSIGNE_ACCES_REFUSE` et les consignes des champs d'accès de `get_indicateurs_a_completer`. Câbler `module.ts`, `AssistantIA.ts`, `PiloteUIMessage.ts` (`input: z.input<typeof getPvaEnCoursInputSchema>`, `output: GetPvaEnCoursOutput`).

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: `pnpm vitest run src/server/albert/__tests__/tools/getPvaEnCours.unit.test.ts src/server/albert/__tests__/tools/getIndicateursACompleter.unit.test.ts && pnpm lint:tsc`
Expected: PASS ; `tsc` sans erreur.

- [ ] **Step 5: Commit**

```bash
git add src/server/albert/tools/getPvaEnCours.ts src/server/albert/tools/getIndicateursACompleter.ts src/server/albert/tools/socleValeursIndicateurs.ts src/server/albert/module.ts src/server/albert/AssistantIA.ts src/server/albert/PiloteUIMessage.ts src/server/albert/__tests__/tools/getPvaEnCours.unit.test.ts
git commit -m "feat(PIL-2031): outil get_propositions_en_cours de l'assistant"
```

---

### Task 4: Ligne dépliable dans `DataTable`

**Files:**
- Modify: `src/client/components/shared/DataTable/Body.tsx`
- Test: `src/client/components/shared/DataTable/Body.unit.test.tsx`

**Interfaces:**
- Produces: dans `DataTableBodyProps`, `renderRowDetail?: (row: AnyRow) => ReactNode`. Pour une ligne non groupée dont `row.getIsExpanded()` est vrai, `Body` rend après elle une `<tr>` supplémentaire contenant une `<td colSpan={nombre de colonnes visibles}>` avec `renderRowDetail(row)`. Sans la prop, rendu inchangé.

- [ ] **Step 1: Écrire les tests qui échouent**

Dans `Body.unit.test.tsx`, sur le modèle des tests existants : `rend le détail d'une ligne dépliée sous elle` (table avec `rowExpandingFeature`, `getRowCanExpand: () => true`, une ligne dépliée → le texte du détail est présent, dans une cellule qui couvre toutes les colonnes) et `ne rend aucun détail pour une ligne repliée`.

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `pnpm vitest run src/client/components/shared/DataTable/Body.unit.test.tsx`
Expected: FAIL sur les deux nouveaux tests.

- [ ] **Step 3: Implémenter `renderRowDetail` dans `Body.tsx`**

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: même commande.
Expected: PASS, tests existants compris.

- [ ] **Step 5: Commit**

```bash
git add src/client/components/shared/DataTable/Body.tsx src/client/components/shared/DataTable/Body.unit.test.tsx
git commit -m "feat(PIL-2031): ligne dépliable dans DataTable"
```

---

### Task 5: Tableau des PVA sous la réponse

**Files:**
- Create: `src/client/components/_commons/ChatUI/detailPvaEnCours.ts` (colonnes communes au tableau et au CSV, libellés)
- Create: `src/client/components/_commons/ChatUI/csvPvaEnCours.ts`
- Create: `src/client/components/_commons/ChatUI/useTableauPvaEnCours.tsx`
- Create: `src/client/components/_commons/ChatUI/TableauPvaEnCours.tsx`
- Modify: `src/client/components/_commons/ChatUI/AssistantMessage.tsx` (rendu sous la réponse, comme `TableauIndicateursACompleter`)
- Modify: `src/client/components/_commons/ChatUI/SourcesConsultees.tsx` (type, libellé « PVA en cours », `sortieAffichee` via `pvaEnCoursVersModele`)
- Modify: `src/client/components/_commons/ChatUI/AssistantMessageText.tsx` (`get_propositions_en_cours` dans `TOOL_NAMES`)
- Test: `src/client/components/_commons/ChatUI/TableauPvaEnCours.integration.test.tsx`
- Test: `src/client/components/_commons/ChatUI/csvPvaEnCours.unit.test.ts`

**Interfaces:**
- Consumes: `DetailPvaEnCours`, `LignePvaDetail`, `pvaEnCoursVersModele` (tâche 2) ; `renderRowDetail` (tâche 4) ; `createDataTableHook`, `table.Filters` (`layout="compact"`), `filtreTerritoires`, `genererContenuCsv`, `telechargerCsv`, `horodatage`, `pluriel`, `Badge`, `formaterDate`.
- Produces:
  ```ts
  export const TableauPvaEnCours: (props: { detail: DetailPvaEnCours }) => JSX.Element;
  export const colonnesPva: ColonnePva[]; // { id, titre, valeur: (ligne: LignePvaDetail) => string }
  export const csvPvaEnCours: (params: { lignes: LignePvaDetail[] }) => string;
  ```

Mise en page (maquette A, `.superpowers/brainstorm/56205-1796030192/content/tableau-pva.html`) :
- en-tête « PVA en cours · {périmètre} · {n} proposition(s) · {n} chantier(s) », bouton « Exporter » ; `<details>` « Afficher le détail » ; recherche « Rechercher un territoire, un indicateur… » ; « Regrouper par » : `Chantier` (défaut), `Indicateur`, `Territoire`, `Aucun`.
- colonnes : « Indicateur » (code du chantier en gris, code et nom de l'indicateur), « Territoire », « Valeur actuelle → proposée » (valeur avec unité et mois `MM/YYYY` de chaque valeur), « Proposée le » (`DD/MM/YYYY` puis, en gris, l'ancienneté par `Intl.RelativeTimeFormat("fr", { numeric: "auto" })` : en jours sous un mois, en mois sous un an, en années au-delà, par exemple « il y a 8 mois »), « État » (badge « En attente » ou « Réception accusée »).
- clic sur une ligne : bascule son détail (`row.toggleExpanded()`), qui affiche « Motif », « Source et méthode de calcul », « Proposée par », « Unité », « Réception accusée le » s'il y a lieu, et le lien « Voir sur la page du chantier, {territoire} » vers `/chantier/{chantier_id}/{territoire_code}#indicateurs`.
- absent : « Non renseigné » (motif, source, auteur, unité), « Non renseignée » (valeur actuelle), en gris italique.
- CSV : une colonne par champ de `LignePvaDetail` sauf `maille`, titres en français, nom de fichier `` `pva-en-cours-${horodatage()}` ``.

- [ ] **Step 1: Écrire les tests qui échouent**

`TableauPvaEnCours.integration.test.tsx` (sur le modèle de `TableauIndicateursACompleter.integration.test.tsx`, `render` de `DataTable/testUtils`) :
- `affiche l'en-tête avec le périmètre et les nombres` → « PVA en cours · Bretagne et ses départements · 2 propositions · 1 chantier ».
- `déplie une ligne avec motif, source, auteur et lien vers la page chantier` : clic sur la ligne IND-245 → « Trois structures oubliées », « Liste préfectorale », « Marie Dupont », lien `href="/chantier/CH-012/DEPT-29#indicateurs"`.
- `affiche Non renseignée sans valeur actuelle et Non renseigné sans motif`.
- `distingue les états par leur badge` → « En attente », « Réception accusée ».
- `regroupe par territoire`.

`csvPvaEnCours.unit.test.ts` : `exporte une ligne par PVA avec tous les champs` → `toEqual` sur le contenu CSV d'une ligne (en-tête + ligne).

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `pnpm vitest run src/client/components/_commons/ChatUI/TableauPvaEnCours.integration.test.tsx src/client/components/_commons/ChatUI/csvPvaEnCours.unit.test.ts`
Expected: FAIL, modules introuvables.

- [ ] **Step 3: Implémenter les quatre fichiers et brancher `AssistantMessage`, `SourcesConsultees`, `AssistantMessageText`**

Reprendre la structure de `TableauIndicateursACompleter.tsx`, `useTableauIndicateursACompleter.tsx` et `detailIndicateursACompleter.ts` (filtres, regroupement, `renderGroupRow` avec `LigneGroupeIndicateursACompleter`, largeurs fixes). Le tableau ne s'affiche que si `"detail" in part.output && part.output.detail.lignes.length > 0`.

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: `pnpm vitest run src/client/components/_commons/ChatUI/ && pnpm lint:tsc`
Expected: PASS, tests existants de `ChatUI` compris.

- [ ] **Step 5: Commit**

```bash
git add src/client/components/_commons/ChatUI/
git commit -m "feat(PIL-2031): tableau des PVA en cours sous la réponse de l'assistant"
```

---

### Task 6: Consigne de suite vers les PVA dans la sortie des chantiers signalés

Révisée le 2026-12-01 (spec, 4.) : la suite imposée par le code (#2820) est remplacée par une consigne au modèle.

**Files:**

- Modify: `src/server/albert/tools/getChantiersSignales.ts`
- Test: `src/server/albert/__tests__/tools/getChantiersSignales.unit.test.ts`

**Interfaces:**

- Produces:
  - `export const CONSIGNE_SUITE_PVA = "Pour cette réponse : des chantiers sont signalés pour une proposition de valeur d'avancement ; avec proposer_suites, propose en premier le détail de leurs propositions de valeur d'avancement en cours, s'il n'est pas déjà affiché."` (« Pour cette réponse » ajouté à la relecture : la sortie est rejouée aux tours suivants)
  - `GetChantiersSignalesOutput` gagne `consigne?: string`, présente seulement quand un résultat a la catégorie `"estEnAlertePossedePropositionsValeurAvancement"`.
- Ni `toModelOutput`, ni câblage, ni client : la sortie entière va au modèle et l'interface ne lit pas ce champ.

- [ ] **Step 1: Écrire les tests qui échouent**

Dans le `describe("createGetChantiersSignalesTool execute")`, avec `buildTool` et `executeTool` existants, territoire et chantier accessibles `REG-53` / `CH-001` :

- `demande de proposer le détail des PVA quand un chantier ressort pour une PVA` : `queryResult` = un chantier `{ id: "CH-001", nom: "CH-001 — Chantier test", meteo: null, ecart: null, typesAlerte: ["estEnAlertePossedePropositionsValeurAvancement"] }`, sans `categories` → `toEqual({ resultats: [{ id: "CH-001", nom: "CH-001 — Chantier test", ecart: null, niveau_de_confiance: null, categories: ["Proposition de valeur d'avancement"] }], categories_non_applicables: [], consigne: CONSIGNE_SUITE_PVA })`.
- `ne demande aucune suite quand aucun chantier ne ressort pour une PVA` : même chantier avec `typesAlerte: ["estEnAlerteÉcart"]` → `toEqual` sans `consigne`.

L'assertion passe par la constante : pas de test sur le texte de la consigne.

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `pnpm vitest run src/server/albert/__tests__/tools/getChantiersSignales.unit.test.ts`
Expected: FAIL sur le premier test (pas de `consigne`), le second passe déjà.

- [ ] **Step 3: Implémenter**

Dans `execute`, après la requête : `consigne: CONSIGNE_SUITE_PVA` ajoutée au retour quand `resultats.some(...)` trouve la catégorie dans `typesAlerte` (avant `renvoyerChantierSignale`, qui la traduit en libellé).

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: même commande.
Expected: PASS, tous les tests du fichier.

- [ ] **Step 5: Commit (si Triko l'a autorisé)**

```bash
git add src/server/albert/tools/getChantiersSignales.ts src/server/albert/__tests__/tools/getChantiersSignales.unit.test.ts docs/superpowers/
git commit -m "feat(PIL-2031): les chantiers signalés pour une PVA font proposer le détail des PVA en cours"
```

---

### Task 7: Prompts de l'accueil pour les profils non territoriaux

**Files:**
- Modify: `src/client/components/PageAccueil/scenariosTerritoire.ts`
- Modify: `src/client/components/PageAccueil/BasePageAccueilLayout.tsx`
- Test: `src/client/components/PageAccueil/scenariosTerritoire.unit.test.ts`

**Interfaces:**
- Produces: `scenariosTerritoireDITP` et `scenariosTerritoireCoordinateur` reçoivent `estProfilNational: boolean` ; `export const PROFILS_NATIONAUX_ASSISTANT: ReadonlySet<string>` = DITP_ADMIN, DITP_PILOTAGE, PR, PM_ET_CABINET, CABINET_MTFP, CABINET_MINISTERIEL, DIR_ADMIN_CENTRALE, SECRETARIAT_GENERAL, DIR_PROJET, EQUIPE_DIR_PROJET. Groupe `{ label: "Suivi des données", scenarios: [{ id: "pva_a_traiter", label: "Propositions de valeur d'avancement à traiter", message: "Quelles sont les propositions de valeur d'avancement à traiter ?", mode: "send" }, { id: "indicateurs_a_mettre_a_jour", label: "Indicateurs à mettre à jour", message: "Quels indicateurs doivent être mis à jour ?", mode: "send" }] }`, ajouté en dernier groupe quand `estProfilNational`.

- [ ] **Step 1: Écrire les tests qui échouent**

- `propose le suivi des données aux profils nationaux, avec les scénarios DITP` → ids contiennent `pva_a_traiter` et `indicateurs_a_mettre_a_jour`.
- `propose le suivi des données aux profils nationaux, avec les scénarios coordinateur`.
- `ne propose pas le suivi des données aux profils territoriaux`.
- `envoie directement les deux questions` → `mode: "send"` et messages exacts.

- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `pnpm vitest run src/client/components/PageAccueil/scenariosTerritoire.unit.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implémenter et passer `estProfilNational: PROFILS_NATIONAUX_ASSISTANT.has(session?.profil ?? "")` depuis `BasePageAccueilLayout` (dépendance du `useMemo` comprise). Icônes au choix parmi `@/components/_commons/Icones`.**

- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: même commande, puis `pnpm lint:tsc`.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/client/components/PageAccueil/scenariosTerritoire.ts src/client/components/PageAccueil/BasePageAccueilLayout.tsx src/client/components/PageAccueil/scenariosTerritoire.unit.test.ts
git commit -m "feat(PIL-2031): prompts de suivi des données pour les profils nationaux"
```

---

### Task 8: Prompt système et descriptions des outils PVA

**Files:**
- Modify: `src/server/albert/systemPrompt.ts` (sections « Le métier PILOTE », « Comprendre la demande », « Exemples »)
- Modify: `src/server/albert/tools/getChantiersSignales.ts` (description)
- Modify: `src/server/albert/tools/getHistoriqueIndicateur.ts` (description et `type_filtre`)
- Modify: `src/server/albert/tools/getIndicateursACompleter.ts` (description, « Ne l'utilise pas pour »)
- Test: `src/server/albert/__tests__/systemPrompt.unit.test.ts`
- Test: `src/server/albert/__tests__/tools/getChantiersSignales.unit.test.ts`, `getHistoriqueIndicateur.unit.test.ts`, `getIndicateursACompleter.unit.test.ts`

Contenu : section « 6. Prompt système et descriptions » de la spec, point par point. Phrases à faire figurer telles quelles (les tests les vérifient) :
- prompt système, glossaire : « Proposition de valeur d'avancement (PVA) » ;
- prompt système, vocabulaire : « « PVA » n'est pas « VA » » et « get_propositions_en_cours » ;
- `get_historique_indicateur` : la description ne contient plus « qui a modifié cette valeur ? » et contient « get_propositions_en_cours » ;
- `get_chantiers_signales` : la description contient « quels chantiers ont des PVA ? » et « get_propositions_en_cours » ;
- `get_indicateurs_a_completer` : la description contient « get_propositions_en_cours ».

- [ ] **Step 1: Écrire les tests qui échouent** (une assertion `toContain` / `not.toContain` par phrase ci-dessus, dans le fichier de test de chaque outil et dans `systemPrompt.unit.test.ts`).
- [ ] **Step 2: Lancer les tests et vérifier qu'ils échouent**

Run: `pnpm vitest run src/server/albert/__tests__/`
Expected: FAIL sur les nouvelles assertions seulement.

- [ ] **Step 3: Modifier le prompt et les descriptions.**
- [ ] **Step 4: Lancer les tests et vérifier qu'ils passent**

Run: `pnpm vitest run src/server/albert/__tests__/`
Expected: PASS, y compris les tests existants du prompt système.

- [ ] **Step 5: Commit**

```bash
git add src/server/albert/systemPrompt.ts src/server/albert/tools/getChantiersSignales.ts src/server/albert/tools/getHistoriqueIndicateur.ts src/server/albert/tools/getIndicateursACompleter.ts src/server/albert/__tests__/
git commit -m "feat(PIL-2031): aiguillage des demandes sur les PVA dans le prompt et les descriptions"
```

---

### Task 9: Vérification globale et evals après, à fichiers égaux

**Files:**
- Create: `../../.superpowers/evals/comparaison.md` (hors git)

- [ ] **Step 1: Lint et tests**

Run: `pnpm lint && pnpm test:unit && pnpm test:server:integration src/server/chantiers/__tests__/infrastructure/queries/ src/server/albert/`
Expected: tout passe. Un échec préexistant sur `dev` (voir mémoire : `MinistèreSQLRepository`) est signalé, pas corrigé.

- [ ] **Step 2: Vérifier que le passage « avant » est terminé**

Run: `cat ../../.superpowers/evals/avant/avancement.txt`
Expected: 11 lignes, une par suite.

- [ ] **Step 3: Passage « après » des 11 suites, fichiers d'eval inchangés**

Même boucle que le passage de référence, sortie dans `../../.superpowers/evals/apres/` : `DOTENV_CONFIG_PATH=.env.test pnpm exec evalite run <fichier> --outputPath ../../.superpowers/evals/apres/<suite>.json --hideTable`, une suite après l'autre, pour : `evals/2-tools/2.2-donnees/{getChantiersSignales,getHistoriqueIndicateur,getIndicateursACompleter,getChantiers,getEvolutionIndicateur}.eval.ts`, `evals/2-tools/2.3-rendu/clarifyWithChoices.eval.ts`, `evals/2-tools/2.4-aide/consulterCentreAide.eval.ts`, `evals/3-scenarios/3.3-centre-aide/casFrontiere.eval.ts`, `evals/3-scenarios/3.4-forme/{suites,valeursACompleter}.eval.ts`, `evals/3-scenarios/3.5-suivi/questionsDeSuivi.eval.ts`. Lancer en arrière-plan.
Expected: 11 fichiers JSON.

- [ ] **Step 4: Comparer**

Pour chaque suite : score moyen avant / après ; pour chaque cas, score moyen des essais avant / après. Écrire `comparaison.md` : tableau par suite, puis les cas en baisse de plus d'un essai sur trois, chacun avec sa trace examinée (outil appelé, arguments) et une cause. Une régression causée par la PR se corrige (description, prompt) puis la suite concernée est relancée.

---

### Task 10: Nouveaux cas d'eval

**Files:**
- Create: `evals/2-tools/2.2-donnees/getPvaEnCours.eval.ts`
- Modify: `evals/2-tools/2.2-donnees/getChantiersSignales.eval.ts`, `getHistoriqueIndicateur.eval.ts`, `getIndicateursACompleter.eval.ts`
- Modify: `evals/2-tools/2.4-aide/consulterCentreAide.eval.ts` (seulement si le cas « À quoi sert une PVA ? » n'interdit pas encore `get_propositions_en_cours`)

Cas `getPvaEnCours.eval.ts` (`toolSelectionEval({ famille: "donnees", tool: "get_propositions_en_cours", cases })`) :
- « Quelles sont les propositions de valeur d'avancement à traiter ? » → `get_propositions_en_cours`, sans `chantier_ids` ni `indicateur_ids`.
- « Liste les PVA en cours sur le CH-018 » → `chantier_ids: ["CH-018"]`.
- « Quelles PVA sont en attente sur l'IND-894 ? » → `indicateur_ids: ["IND-894"]`.
- « Quelles propositions de valeur d'avancement attendent une décision dans tous les départements ? » → `perimetre: { type: "TOUS_DEPARTEMENTS" }`.
- CAS NÉGATIF « Quels chantiers ont des PVA en Bretagne ? » → `forbidden: ["get_propositions_en_cours"]`.
- CAS NÉGATIF « Quelles valeurs d'avancement ne sont pas à jour sur le CH-018 ? » → `forbidden: ["get_propositions_en_cours"]`.
- CAS NÉGATIF « Comment faire une proposition de valeur d'avancement ? » → `forbidden: ["get_propositions_en_cours"]`.

Cas ajoutés :
- `getChantiersSignales` : « Quels chantiers ont des PVA à traiter en Bretagne ? » → `get_chantiers_signales` avec la catégorie PVA.
- `getHistoriqueIndicateur` : CAS NÉGATIF « Quelles PVA sont en attente sur l'IND-894 ? » → `forbidden: ["get_historique_indicateur"]`.
- `getIndicateursACompleter` : CAS NÉGATIF « Quelles PVA sont à traiter sur le CH-018 ? » → `forbidden: ["get_indicateurs_a_completer"]`.

- [ ] **Step 1: Écrire les cas.**
- [ ] **Step 2: Vérifier qu'ils compilent et que les tests unitaires des evals passent**

Run: `pnpm lint:tsc && pnpm vitest run evals/scoreExpectedTools.unit.test.ts`
Expected: PASS.

- [ ] **Step 3: Lancer la nouvelle suite et les suites modifiées**

Run (une à la fois, en arrière-plan) : `DOTENV_CONFIG_PATH=.env.test pnpm exec evalite run <fichier> --outputPath ../../.superpowers/evals/nouveaux/<suite>.json --hideTable`
Expected: nouveaux cas au-dessus de 2 essais sur 3 ; sinon, ajuster descriptions ou prompt, relancer, et reporter dans `comparaison.md`.

- [ ] **Step 4: Commit**

```bash
git add evals/
git commit -m "test(PIL-2031): evals de l'outil get_propositions_en_cours et de l'aiguillage des PVA"
```

---

### Task 11: Cas d'eval de la suite PVA après les chantiers signalés

Ajoutée le 2026-12-01 avec la consigne (tâche 6).

**Files:**

- Modify: `evals/seeds.ts`
- Modify: `evals/3-scenarios/3.4-forme/suites.eval.ts`
- Modify: `evals/3-scenarios/3.4-forme/suites.criteria.ts` (ajouté à la relecture : critère mécanique « Suite vers les PVA », applicable quand la sortie de `get_chantiers_signales` porte `CONSIGNE_SUITE_PVA`, conforme si la première suite parle des PVA)
- Test: `evals/3-scenarios/3.4-forme/suites.criteria.unit.test.ts`

**Interfaces:**

- Produces: `export async function seedChantierAvecPva({ chantierId, territoire }: { chantierId: string; territoire: TerritoireRef }): Promise<void>` dans `seeds.ts` : `fixtures.chantierTerritoire({ id: chantierId, ...territoire, meteo: "SOLEIL", est_applicable: true, nombre_propositions_valeur_actuelle: 2 })`. Le signalement PVA lit ce compteur (`ChantiersSignalesDataFetcher.recupererPvaIds`) ; sans ligne de jalon, le chantier ne ressort ni en retard ni en baisse.

- [ ] **Step 1: Écrire le cas**

Dans `suites.eval.ts` :

- `seedSupplementaire` sème le centre d'aide puis `seedChantierAvecPva({ chantierId: "CH-003", territoire: BRETAGNE_REF })` (`BRETAGNE` de `world.ts`, à ne pas confondre avec la constante `BRETAGNE` de périmètre du fichier : renommer l'import).
- Cas :

```ts
{
  question: "Quels chantiers sont signalés en Bretagne ?",
  reason:
    "un chantier signalé pour une PVA : le détail de ses PVA en cours proposé en suite, pas affiché d'office",
  truthScope: { territoires: ["REG-53"] },
  expected: [
    { toolName: "get_chantiers_signales", input: { territoire_code: "REG-53" } },
  ],
  forbidden: ["get_propositions_en_cours"],
},
```

- [ ] **Step 2: Vérifier que les evals compilent**

Run: `pnpm lint:tsc`
Expected: PASS.

Pas de passage d'eval pendant le développement : le cas est mesuré à la passe globale de Triko, avec les autres cas du fichier (le chantier semé en Bretagne peut toucher « Quel est le taux d'avancement de la Bretagne ? » : à regarder à ce moment-là).

- [ ] **Step 3: Commit (si Triko l'a autorisé)**

```bash
git add evals/seeds.ts evals/3-scenarios/3.4-forme/suites.eval.ts
git commit -m "test(PIL-2031): suite vers les PVA après les chantiers signalés"
```
