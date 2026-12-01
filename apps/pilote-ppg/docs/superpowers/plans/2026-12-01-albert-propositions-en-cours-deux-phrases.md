# Propositions en cours en deux phrases : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** l'assistant répond aux propositions de valeur d'avancement en cours en deux phrases (le total, puis le renvoi au tableau), et le tableau détaillé s'affiche ouvert.

**Architecture :** le modèle ne lit plus que le total, le périmètre, les demandes sans proposition et les champs d'accès, plus une consigne de forme. La sortie stockée garde le détail pour l'interface. Le tableau perd son `<details>`.

**Tech Stack :** Next.js 14, AI SDK (`tool`, `toModelOutput`), Vitest, Testing Library.

**Spec :** `apps/pilote-ppg/docs/superpowers/specs/2026-12-01-albert-propositions-en-cours-deux-phrases-design.md`

## Global Constraints

- Branche depuis `dev` : `feat/albert-propositions-en-cours-deux-phrases`.
- Pas de commit sans demande explicite de Triko. Messages prévus : `type(ppg): description en français`.
- L'assistant n'écrit jamais le sigle « PVA » : la consigne dit « propositions de valeur d'avancement ».
- Pas d'eval de forme, et pas de `pnpm eval` pendant le développement.
- Pas de test sur le texte de la consigne, de la description de l'outil ni du prompt système.
- Tests : `expect(result).toEqual(...)` plutôt que des accès par index ; given/when/then en commentaires.
- Prettier uniquement sur les fichiers modifiés.

## Review Focus

1. **Conversation enregistrée avant le changement :** sa sortie stockée contient encore `resume.chantiers`. Au rejeu, le modèle ne doit pas la recevoir. Test : Task 1, `ne rend pas au modèle les chantiers d'une sortie enregistrée avant`.
2. **Total positif avec un chantier demandé sans proposition, ou un chantier hors périmètre :** `sans_proposition_en_cours`, les champs d'accès et la consigne arrivent ensemble. Test : Task 1, `transmet les demandes sans proposition et les champs d'accès avec la consigne`.
3. **Total à zéro :** ni consigne ni tableau (comportement inchangé). Test existant : `n'ajoute pas de consigne de tableau sans PVA`, à renommer en Task 1.
4. **Question qui mêle les propositions à un autre sujet** (« Quels chantiers sont signalés en Bretagne et quelles propositions y sont à traiter ? ») : la consigne ne vaut que pour la partie propositions, d'où sa formulation « sur les propositions de valeur d'avancement en cours ». C'est un comportement du modèle, sans test unitaire : vérification manuelle en Task 3.
5. **Suite venue des chantiers signalés (#2830)**, appel avec `chantier_ids` : la phrase nomme les chantiers du périmètre (« Sur le CH-012 et le CH-047… ») sans énumérer leurs indicateurs. Vérification manuelle en Task 3.

---

### Task 1 : le modèle ne lit que le total

**Files :**
- Modify : `apps/pilote-ppg/src/server/albert/tools/resumePvaEnCours.ts`
- Modify : `apps/pilote-ppg/src/server/albert/tools/sortiePvaEnCours.ts`
- Modify : `apps/pilote-ppg/src/server/albert/tools/getPvaEnCours.ts` (description seulement)
- Modify : `apps/pilote-ppg/src/server/albert/systemPrompt.ts:171`
- Test : `apps/pilote-ppg/src/server/albert/__tests__/tools/resumePvaEnCours.unit.test.ts`
- Test : `apps/pilote-ppg/src/server/albert/__tests__/tools/sortiePvaEnCours.unit.test.ts`
- Test : `apps/pilote-ppg/src/server/albert/__tests__/tools/getPvaEnCours.unit.test.ts`

**Interfaces :**
- Produces : `type ResumePvaEnCours = { perimetre: string; nombre_propositions: number; sans_proposition_en_cours?: string[] }`. Les types `ChantierPvaResume` et `IndicateurPvaResume` disparaissent. `resumerPvaEnCours` garde sa signature.
- Produces : `CONSIGNE_REPONSE_PVA: string`, exportée de `sortiePvaEnCours.ts`, qui remplace `CONSIGNE_TABLEAU_PVA`.

- [ ] **Step 1 : créer la branche**

Run : `git switch -c feat/albert-propositions-en-cours-deux-phrases dev`

- [ ] **Step 2 : écrire les tests qui échouent**

`resumePvaEnCours.unit.test.ts` : le premier test devient `compte les propositions au total` :

```ts
expect(resume).toEqual({
  perimetre: "tous vos territoires",
  nombre_propositions: 3,
});
```

`sortiePvaEnCours.unit.test.ts` :
- importer `CONSIGNE_REPONSE_PVA` au lieu de `CONSIGNE_TABLEAU_PVA` ;
- `avecLignes` : `resume` sans `chantiers` ;
- `retire le détail et ajoute la consigne de réponse` :
  ```ts
  expect(value).toEqual({
    perimetre: "tous vos territoires",
    nombre_propositions: 1,
    consigne: CONSIGNE_REPONSE_PVA,
  });
  ```
- nouveau test `ne rend pas au modèle les chantiers d'une sortie enregistrée avant`. Le résumé de l'ancienne forme est construit dans une variable, puis passé dans `resume`, pour échapper au contrôle des propriétés en trop :
  ```ts
  const resumeEnregistre = {
    perimetre: "tous vos territoires",
    nombre_propositions: 1,
    chantiers: [{ chantier: "CH-012 · France Services", nombre_propositions: 1, indicateurs: [] }],
  };
  // When : pvaEnCoursVersModele({ output: { resume: resumeEnregistre, detail: avecLignes([LIGNE]).detail } })
  expect(value).toEqual({
    perimetre: "tous vos territoires",
    nombre_propositions: 1,
    consigne: CONSIGNE_REPONSE_PVA,
  });
  ```
- nouveau test `transmet les demandes sans proposition et les champs d'accès avec la consigne`. Sortie : résumé à 1 proposition avec `sans_proposition_en_cours: ["CH-018"]`, plus `chantiers_non_accessibles: ["CH-099"]` :
  ```ts
  expect(value).toEqual({
    perimetre: "tous vos territoires",
    nombre_propositions: 1,
    sans_proposition_en_cours: ["CH-018"],
    chantiers_non_accessibles: ["CH-099"],
    consigne: CONSIGNE_REPONSE_PVA,
  });
  ```
- `n'ajoute pas de consigne de tableau sans PVA` devient `n'ajoute pas de consigne sans proposition`, avec le même contenu.

`getPvaEnCours.unit.test.ts`, test `renvoie le résumé et le détail` : `resume` attendu = `{ perimetre: "tous vos territoires", nombre_propositions: 2 }`. Le `detail` attendu ne change pas.

- [ ] **Step 3 : vérifier qu'ils échouent**

Run : `cd apps/pilote-ppg && pnpm vitest run --project server-unit src/server/albert/__tests__/tools/resumePvaEnCours.unit.test.ts src/server/albert/__tests__/tools/sortiePvaEnCours.unit.test.ts src/server/albert/__tests__/tools/getPvaEnCours.unit.test.ts`

Attendu : FAIL. Il y a des `chantiers` en trop dans les résumés, et `CONSIGNE_REPONSE_PVA` n'est pas exportée.

- [ ] **Step 4 : implémenter**

- `resumePvaEnCours.ts` : `resumerPvaEnCours` ne calcule plus que `nombre_propositions` et `sans_proposition_en_cours`. Le commentaire de la fonction dit que le modèle ne lit que le total et que le détail est dans le tableau.
- `sortiePvaEnCours.ts` : `pvaEnCoursVersModele` construit la valeur champ par champ à partir de `resume`. Pas de `...resume` : une sortie enregistrée avant porte encore `chantiers`. La consigne n'est ajoutée que si `nombre_propositions > 0`. Texte exact :

  ```ts
  export const CONSIGNE_REPONSE_PVA =
    "Pour cette réponse, sur les propositions de valeur d'avancement en cours : écris deux phrases. La première donne `nombre_propositions` sur le `perimetre`, nommé avec sa tournure naturelle, comme « En Bretagne et ses départements, vous avez 10 propositions de valeur d'avancement en cours. ». La seconde renvoie au tableau affiché sous ta réponse : « Le tableau ci-dessous en donne le détail. ». N'énumère pas les chantiers ni les indicateurs concernés et ne fais pas de tableau : le tableau affiché les donne. Ajoute une phrase seulement pour `sans_proposition_en_cours` ou un champ d'accès.";
  ```

- `getPvaEnCours.ts`, dans la description, la ligne « Les nombres de propositions sont calculés par l'outil : au total (\`nombre_propositions\`), par chantier et par indicateur. » devient :
  « Le nombre de propositions est calculé par l'outil, au total (\`nombre_propositions\`). Le détail par chantier, indicateur et territoire est affiché à l'utilisateur dans un tableau ; tu ne le reçois pas. »
- `systemPrompt.ts:171` : « … : il donne les chantiers et leur nombre de propositions. » devient « … : le tableau affiché sous ta réponse donne les chantiers et leurs propositions. »

- [ ] **Step 5 : vérifier qu'ils passent**

Run : la commande du Step 3. Attendu : PASS.

- [ ] **Step 6 : commit (sur demande de Triko)**

```bash
git add apps/pilote-ppg/src/server/albert
git commit -m "feat(ppg): l'assistant répond aux propositions en cours en deux phrases"
```

### Task 2 : le tableau des propositions s'affiche ouvert

**Files :**
- Modify : `apps/pilote-ppg/src/client/components/_commons/ChatUI/TableauPvaEnCours.tsx`
- Test : `apps/pilote-ppg/src/client/components/_commons/ChatUI/TableauPvaEnCours.integration.test.tsx`

**Interfaces :** aucune ; les props de `TableauPvaEnCours` ne changent pas.

- [ ] **Step 1 : écrire le test qui échoue**

Nouveau test `affiche le tableau sans repli` :

```ts
render(<TableauPvaEnCours detail={DETAIL} />);
expect(screen.getByRole("table").closest("details")).toBeNull();
```

Le helper `afficherDetail` ne clique plus sur « Afficher le détail » : il se contente d'appeler `render`, et il est renommé `afficher`.

- [ ] **Step 2 : vérifier qu'il échoue**

Run : `cd apps/pilote-ppg && pnpm vitest run --project client src/client/components/_commons/ChatUI/TableauPvaEnCours.integration.test.tsx`

Attendu : FAIL sur `affiche le tableau sans repli`, car le tableau est dans un `<details>`.

- [ ] **Step 3 : implémenter**

Retirer `<details>` et `<summary>` : `table.Filters` (qui garde son `border-t`) et `table.Root` suivent directement l'en-tête. Dans le commentaire du composant, « replié sous la réponse » devient « affiché sous la réponse ».

- [ ] **Step 4 : vérifier qu'il passe**

Run : la commande du Step 2. Attendu : PASS. `AssistantMessage.integration.test.tsx` ne vérifie le repli que pour le tableau des indicateurs à compléter, qui ne change pas.

- [ ] **Step 5 : commit (sur demande de Triko)**

```bash
git add apps/pilote-ppg/src/client/components/_commons/ChatUI/TableauPvaEnCours.tsx apps/pilote-ppg/src/client/components/_commons/ChatUI/TableauPvaEnCours.integration.test.tsx
git commit -m "feat(ppg): le tableau des propositions en cours s'affiche ouvert"
```

### Task 3 : vérification d'ensemble

- [ ] **Step 1 : lint**

Run : `cd apps/pilote-ppg && pnpm lint`. Attendu : aucune erreur. En cas d'écart de format : `pnpm exec prettier --write <fichiers modifiés>`.

- [ ] **Step 2 : tests de l'assistant et du chat**

Run : `cd apps/pilote-ppg && pnpm vitest run --project server-unit src/server/albert && pnpm vitest run --project client src/client/components/_commons/ChatUI`. Attendu : PASS.

- [ ] **Step 3 : essai dans l'application** (configuration `pilote-ppg` de `.claude/launch.json`)

Poser à l'assistant :
1. « Quelles sont les propositions de valeur d'avancement à traiter ? » : deux phrases (total sur tous vos territoires, renvoi), puis le tableau ouvert.
2. « Quels chantiers ont une proposition en attente en Bretagne ? » : deux phrases avec « En Bretagne et ses départements », aucun chantier cité.
3. « Quels chantiers sont signalés en Bretagne et quelles propositions y sont à traiter ? » : la partie sur les chantiers signalés n'est pas réduite à deux phrases (Review Focus 4).
4. La suite « Détaille les propositions… des chantiers signalés » proposée après une question sur les chantiers signalés : la phrase nomme le périmètre sans énumérer les indicateurs (Review Focus 5).

Noter les réponses obtenues dans le compte rendu à Triko, écarts compris.
