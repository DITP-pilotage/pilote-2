# Suites imposées après un outil : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** remplacer la suite PVA câblée en dur dans `get_chantiers_signales` (PR #2820) par des règles centrales qu'une enveloppe applique à n'importe quel outil.

**Architecture :** un registre `outil → règle` (fabrique du conteneur `albert`) ; `AssistantIA` enveloppe les outils qui ont une règle (`execute` ajoute `suites_imposees`, `toModelOutput` le remplace par une consigne) ; une fonction unique, sans dépendance serveur, calcule les boutons pour l'interface et les evals.

**Tech Stack :** TypeScript, AI SDK `ai` v7 (`tool`, `ToolSet`), Awilix (`asModuleFunction`), Vitest, vitest-mock-extended.

**Spec :** `apps/pilote-ppg/docs/superpowers/specs/2026-12-01-albert-suites-imposees-design.md`

Chemins relatifs à `apps/pilote-ppg/`. Branche : celle du worktree, partie de la tête de #2820 (`ed9f41837`) ; elle se pousse sur `feat/PIL-2031-suite-pva-signales`.

## Global Constraints

- Pas de commit sans demande explicite de Triko : chaque étape « Commit » prépare seulement le message, un seul commit à la fin si Triko le demande.
- `proposer_suites` garde son nom et la forme de sa sortie.
- Deux suites au plus sous une réponse : `NOMBRE_MAX_SUITES` (2).
- Champ de sortie : `suites_imposees` ; clé de consigne pour le modèle : `consigne_suite`.
- Consigne, une phrase par suite, jointes par une espace : `Une suite vers ${sujet} est affichée par l'interface : ne la propose pas toi-même.`
- Sujet de la règle PVA : `le détail des PVA en cours`.
- `suiteImposee.ts` et `suitesDesSorties.ts` : aucune dépendance serveur (importés par l'interface et les evals).
- Tests : `// Given / // When / // Then`, `toEqual` sur l'objet entier, pas de test sur le texte de la consigne (comparer à `consigneSuitesImposees(...)`), pas de variable d'un ou deux caractères.
- `console.error` précédé de `// eslint-disable-next-line no-console` (règle `no-console`).
- Pas d'evals pendant le développement.

## Review Focus

1. Outil qui streame (encarts) avec une règle : seul le résultat final porte les suites, les intermédiaires passent tels quels. → test en Task 1.
2. Conversation rechargée sans `suites_imposees` (historique, anciennes conversations) : `toModelOutput` enveloppé rend exactement le rendu de l'outil. → test en Task 1.
3. Règle en échec (base indisponible) : l'outil répond quand même, sans suite. → test en Task 1.
4. Suite du modèle qui reprend la suite imposée à la casse ou à la ponctuation près : un seul bouton. → test en Task 2.
5. `chantier_ids` qui contient un chantier inaccessible : il n'est pas cité dans le libellé. → test en Task 3.

---

### Task 0: préparer le worktree

- [ ] **Étape 1 :** `pnpm install` à la racine du worktree (pas de `node_modules`). Attendu : installation sans erreur.
- [ ] **Étape 2 :** `pnpm exec vitest run --project server-unit src/server/albert/__tests__/tools/proposerSuites.unit.test.ts` dans `apps/pilote-ppg`. Attendu : PASS.

### Task 1: types, consigne et enveloppe

**Files :**

- Create : `src/server/albert/suitesImposees/suiteImposee.ts`
- Create : `src/server/albert/suitesImposees/avecSuitesImposees.ts`
- Modify : `src/server/albert/tools/proposerSuites.ts` (`suitesEligibles` générique, `normaliser` exporté)
- Test : `src/server/albert/__tests__/suitesImposees/avecSuitesImposees.unit.test.ts`

**Interfaces :**

- Produces, dans `suiteImposee.ts` :
  ```ts
  export const SUITES_IMPOSEES = "suites_imposees";
  export type SuiteImposee = { label: string; sujet: string };
  export type SortieAvecSuitesImposees = { suites_imposees?: SuiteImposee[] };
  export type RegleSuitesImposees<INPUT, OUTPUT> = (params: {
    input: INPUT;
    output: OUTPUT;
  }) => Promise<SuiteImposee[]>;
  /** `never` accepte toute règle : l'enveloppe ignore les types de l'outil. */
  export type ReglesSuitesImposees = Partial<
    Record<keyof PiloteUITools, RegleSuitesImposees<never, never>>
  >;
  export function consigneSuitesImposees({
    suites,
  }: {
    suites: SuiteImposee[];
  }): string;
  ```
- Produces, dans `avecSuitesImposees.ts` :
  ```ts
  export function avecSuitesImposees({
    outil,
    regle,
  }: {
    outil: ToolSet[string];
    regle: RegleSuitesImposees<never, never>;
  }): ToolSet[string];
  export function appliquerSuitesImposees({
    tools,
    regles,
  }: {
    tools: ToolSet;
    regles: ReglesSuitesImposees;
  }): ToolSet;
  ```
- Produces, dans `proposerSuites.ts` : `export const normaliser` (inchangé) et
  `export function suitesEligibles<S extends Suite>({ suites, messages }: { suites: S[]; messages: ModelMessage[] }): S[]`.

- [ ] **Étape 1 : écrire les tests qui échouent**

Fixtures : `SUITE = { label: "Détaille les PVA en cours par indicateur : Bretagne (REG-53) et ses départements", sujet: "le détail des PVA en cours" }` ; un outil `tool({ inputSchema: z.object({}), execute: async () => ({ resultats: ["CH-012"] }) })` ; options d'exécution `{ toolCallId: "test", messages, abortSignal: undefined, context: {} }` comme dans `getChantiersSignales.unit.test.ts`.

| Test                                                                                                                                                                            | Then                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `ajoute les suites de la règle à la sortie de l'outil`                                                                                                                          | `{ resultats: ["CH-012"], suites_imposees: [SUITE] }`                                                             |
| `rend la sortie telle quelle quand la règle ne propose rien`                                                                                                                    | `{ resultats: ["CH-012"] }`                                                                                       |
| `écarte une suite déjà posée dans la conversation` (message utilisateur `` `${SUITE.label} ?` ``)                                                                               | `{ resultats: ["CH-012"] }`                                                                                       |
| `rend la sortie sans suite quand la règle échoue` (règle rejetée, `console.error` espionné et muet)                                                                             | `{ resultats: ["CH-012"] }`                                                                                       |
| `ajoute les suites au dernier résultat d'un outil qui streame` (`execute: async function* () { yield { etape: 1 }; yield { etape: 2 }; }`, résultats collectés par `for await`) | `[{ etape: 1 }, { etape: 2 }, { etape: 2, suites_imposees: [SUITE] }]`                                            |
| `remplace les suites par la consigne dans le rendu JSON par défaut` (outil sans `toModelOutput`)                                                                                | `{ type: "json", value: { resultats: ["CH-012"], consigne_suite: consigneSuitesImposees({ suites: [SUITE] }) } }` |
| `passe au rendu de l'outil sa sortie sans les suites` (`toModelOutput: ({ output }) => ({ type: "json", value: output })`)                                                      | idem ligne précédente                                                                                             |
| `ajoute la consigne à la fin d'un rendu texte` (`toModelOutput: () => ({ type: "text", value: "Encart" })`)                                                                     | ``{ type: "text", value: `Encart\n\n${consigneSuitesImposees({ suites: [SUITE] })}` }``                           |
| `rend le rendu de l'outil tel quel sans suite` (sortie sans `suites_imposees`, outil à rendu texte)                                                                             | `{ type: "text", value: "Encart" }`                                                                               |
| `n'enveloppe que les outils qui ont une règle` (`appliquerSuitesImposees` sur `{ avec, sans }`, règle pour `avec`)                                                              | `expect(tools.sans).toBe(sans)`                                                                                   |

`regles` est typé `ReglesSuitesImposees` : dans le dernier test, utiliser deux noms d'outils réels (`get_chantiers_signales`, `get_chantiers`).

- [ ] **Étape 2 :** `pnpm exec vitest run --project server-unit src/server/albert/__tests__/suitesImposees/avecSuitesImposees.unit.test.ts`. Attendu : FAIL (modules absents).

- [ ] **Étape 3 : implémenter**

`execute` enveloppé : appelle l'original ; si le résultat est un `AsyncIterable` (`Symbol.asyncIterator`), rend un générateur qui relaie chaque sortie puis, si des suites existent, rend une fois de plus la dernière avec `suites_imposees` (le SDK prend la dernière valeur pour résultat final, les autres pour intermédiaires) ; sinon attend la sortie. Suites = `suitesEligibles({ suites: await regle({ input: input as never, output: sortie as never }), messages })` ; une règle qui lève : `console.error` et aucune suite. Sans suite, la sortie d'origine est rendue, sans clé.

`toModelOutput` enveloppé : retire `suites_imposees`, appelle le `toModelOutput` de l'outil (attendu, il peut rendre une promesse) ou, à défaut, le rendu par défaut du SDK (`{ type: "json", value: JSON.parse(JSON.stringify(sortie)) }`) ; avec des suites, ajoute `consigne_suite` à une valeur JSON objet, `\n\n` + consigne à un texte ; tout autre rendu passe tel quel. Un outil sans `execute` est rendu tel quel.

- [ ] **Étape 4 :** même commande qu'à l'étape 2, puis `src/server/albert/__tests__/tools/proposerSuites.unit.test.ts`. Attendu : PASS.

### Task 2: une seule fonction pour les boutons

**Files :**

- Create : `src/server/albert/suitesImposees/suitesDesSorties.ts`
- Modify : `src/client/components/_commons/ChatUI/assistantEvents.ts` (`suitesAffichees`, retrait de `isChantiersSignales`, `dernieresSuites`, `isPresentedSuites`)
- Modify : `src/client/components/_commons/ChatUI/AssistantMessage.tsx` (si la signature de `suitesAffichees` change)
- Modify : `evals/3-scenarios/evidence.ts` (`suitesAffichees` délègue)
- Test : `src/client/components/_commons/ChatUI/assistantEvents.unit.test.ts` (bloc `describe("suitesAffichees")`)

**Interfaces :**

- Consumes : `SUITES_IMPOSEES`, `SuiteImposee` (Task 1) ; `PROPOSER_SUITES`, `NOMBRE_MAX_SUITES`, `normaliser`, `Suite` (`proposerSuites.ts`).
- Produces :

  ```ts
  /** Les suites imposées de toutes les sorties, dans l'ordre, puis celles du dernier proposer_suites ; sans doublon (normaliser), deux au plus. */
  export function suitesDesSorties({
    sorties,
  }: {
    sorties: { toolName: string; output: unknown }[];
  }): Suite[]; // { label } seulement ; [] sans suite ; sortie mal formée ignorée
  ```

  `assistantEvents.ts` garde `suitesAffichees(parts): Suite[] | null` : parts `tool-*` à l'état `output-available` → `{ toolName: part.type.slice("tool-".length), output: part.output }`. `evidence.ts` garde `suitesAffichees(toolResults): string[]`.

- [ ] **Étape 1 : adapter et compléter les tests de `suitesAffichees`**

Reprendre les quatre tests de #2820 avec `output.suites_imposees: [{ label: SUITE_PVA, sujet: "le détail des PVA en cours" }]` à la place de `suite_pva`, et ajouter :

| Test                                                                                                                                                               | Then                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| `ne duplique pas une suite que le modèle reprend à la casse et à la ponctuation près` (modèle : `` `${SUITE_PVA.toLowerCase()} ?` ``, `"Synthèse de la Bretagne"`) | `[{ label: SUITE_PVA }, { label: "Synthèse de la Bretagne" }]` |
| `lit les suites imposées de n'importe quel outil` (part `tool-get_chantiers` déclarée dans une constante, sortie avec `suites_imposees`)                           | `[{ label: … }]`                                               |

- [ ] **Étape 2 :** `pnpm exec vitest run --project client src/client/components/_commons/ChatUI/assistantEvents.unit.test.ts`. Attendu : FAIL.
- [ ] **Étape 3 :** implémenter `suitesDesSorties`, puis brancher `assistantEvents.ts` et `evidence.ts` dessus (imports devenus inutiles retirés).
- [ ] **Étape 4 :** même commande. Attendu : PASS.

### Task 3: règle des PVA, registre et câblage

**Files :**

- Create : `src/server/albert/suitesImposees/suitePvaDesSignales.ts`
- Create : `src/server/albert/suitesImposees/reglesSuitesImposees.ts`
- Modify : `src/server/albert/module.ts` (cradle + `asModuleFunction`)
- Modify : `src/server/albert/AssistantIA.ts` (`construireTools` rend `appliquerSuitesImposees(...)`)
- Modify : `src/server/albert/tools/getChantiersSignales.ts` et son test : retour à l'état de #2817 (`git checkout origin/feat/PIL-2031-pva-en-cours-assistant -- <les deux fichiers>`), puis `export` du type `GetChantiersSignalesInput`
- Test : `src/server/albert/__tests__/suitesImposees/suitePvaDesSignales.unit.test.ts`

**Interfaces :**

- Consumes : `RegleSuitesImposees`, `ReglesSuitesImposees`, `appliquerSuitesImposees` (Task 1) ; `GetChantiersSignalesInput`, `GetChantiersSignalesOutput` ; `libelleCategorieSignalement` ; `GetTerritoiresIdentiteQuery`.
- Produces :

  ```ts
  // suitePvaDesSignales.ts
  export function regleSuitePvaDesSignales({
    getTerritoiresIdentiteQuery,
    chantiersAccessibles,
  }: {
    getTerritoiresIdentiteQuery: GetTerritoiresIdentiteQuery;
    chantiersAccessibles: string[];
  }): RegleSuitesImposees<
    GetChantiersSignalesInput,
    GetChantiersSignalesOutput
  >;
  // reglesSuitesImposees.ts
  export function createReglesSuitesImposees({
    getTerritoiresIdentiteQuery,
  }: {
    getTerritoiresIdentiteQuery: GetTerritoiresIdentiteQuery;
  }): ({
    chantiersAccessibles,
  }: {
    chantiersAccessibles: string[];
  }) => ReglesSuitesImposees;
  // { get_chantiers_signales: regleSuitePvaDesSignales(...) }
  ```

- [ ] **Étape 1 : écrire les tests qui échouent**

Fixtures reprises de #2820 : `GetTerritoiresIdentiteQuery` mocké (NAT-FR France, REG-53 Bretagne, DEPT-29 Finistère) ; un chantier signalé `{ id: "CH-012", nom: "CH-012 — France Services", ecart: null, niveau_de_confiance: null, categories: [libelleCategorieSignalement({ categorie: "estEnAlertePossedePropositionsValeurAvancement" })] }`. Sujet attendu partout : `"le détail des PVA en cours"`.

| Test                                                                             | Entrée                                                             | Libellé attendu                                                                                                 |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `propose la suite vers les PVA dès qu'un chantier ressort avec la catégorie PVA` | REG-53, sans `categories`                                          | `Détaille les PVA en cours par indicateur : Bretagne (REG-53) et ses départements`                              |
| `vise toutes les régions et tous les départements depuis la France`              | NAT-FR                                                             | `Détaille les PVA en cours par indicateur : toutes les régions et tous les départements`                        |
| `vise le seul département depuis un département`                                 | DEPT-29                                                            | `Détaille les PVA en cours par indicateur : Finistère (DEPT-29)`                                                |
| `cite les chantiers demandés`                                                    | REG-53, `chantier_ids: ["CH-012", "CH-047"]`, les deux accessibles | `Détaille les PVA en cours par indicateur des chantiers CH-012, CH-047 : Bretagne (REG-53) et ses départements` |
| `ne cite que les chantiers accessibles`                                          | REG-53, `chantier_ids: ["CH-012", "CH-999"]`, accessible : CH-012  | `Détaille les PVA en cours par indicateur des chantiers CH-012 : Bretagne (REG-53) et ses départements`         |
| `ne propose rien sans chantier signalé pour une PVA`                             | catégorie `estEnAlerteÉcart` seule                                 | `[]`                                                                                                            |

- [ ] **Étape 2 :** `pnpm exec vitest run --project server-unit src/server/albert/__tests__/suitesImposees/suitePvaDesSignales.unit.test.ts`. Attendu : FAIL.
- [ ] **Étape 3 :** implémenter la règle (libellé par maille et chantiers cités repris de `libelleSuitePva` de #2820 ; territoire introuvable → `[]`), le registre, l'enregistrement dans `module.ts` (`createReglesSuitesImposees: ReturnType<typeof createReglesSuitesImposees>`), le câblage dans `AssistantIA.construireTools`, puis le retour de `getChantiersSignales.ts` à #2817.
- [ ] **Étape 4 :** même commande, puis `src/server/albert/__tests__/tools/getChantiersSignales.unit.test.ts`. Attendu : PASS.

### Task 4: documentation et vérification

**Files :**

- Modify : `docs/superpowers/specs/2026-11-30-albert-pva-en-cours-design.md` (section « 4. Suite depuis les chantiers signalés » et décision 4 : renvoi au mécanisme générique, `suites_imposees` à la place de `suite_pva`)

- [ ] **Étape 1 :** mettre à jour la section 4 de la spec PVA.
- [ ] **Étape 2 :** `pnpm exec prettier --write` sur les fichiers modifiés et créés (jamais sur un dossier).
- [ ] **Étape 3 :** `pnpm lint` dans `apps/pilote-ppg`. Attendu : aucune erreur (oxlint, tsc, prettier).
- [ ] **Étape 4 :** `pnpm test:unit`. Attendu : PASS.
- [ ] **Étape 5 :** `git grep -n "suite_pva\|CONSIGNE_SUITE_PVA\|isChantiersSignales"` hors specs. Attendu : aucun résultat.
- [ ] **Étape 6 : Commit** (seulement à la demande de Triko) :
  ```
  refactor(PIL-2031): suites imposées par des règles centrales, applicables à tout outil

  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```
  Description de #2820 à mettre à jour au moment de pousser.
