# Bloc « Cible » de la fiche et de la carte indicateur (PIL-2075) : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** la synthèse de la fiche indicateur affiche le même bloc « Cible » que la carte, y compris l'état « Cible non renseignée ».

**Architecture:** un composant `IndicateurCible` remplace `IndicateurCardCible` et `IndicateurProgression`. Il reçoit la cible ou `null` et rend trois états : taux, sans taux, sans cible. La carte (`IndicateurAvancement`) et la fiche (`IndicateurSynthesePanel`) l'appellent toutes les deux.

**Tech Stack:** React 19, TanStack Query, Tailwind 4, `@pilote/kpilote-ui`.

**Spec:** `docs/superpowers/specs/2026-11-27-fiche-indicateur-cible-design.md`

## Global Constraints

- Branche `feat/PIL-2075-fiche-cible`, ouverte depuis `dev`. Ce plan couvre la PR 1 (PIL-2075). PIL-2076 (barre hachurée) aura ses tâches une fois l'arbitrage rendu.
- Aucune évolution de l'API ni de `kpilote-shared`.
- Textes : titre « Cible », « Objectif : {valeur cible avec unité} · {MM/AAAA} » sur une seule ligne, « Cible non renseignée » sans cible, « - » (tiret simple) à la place du taux absent.
- Échéance au format mois/année (`formatMonthYearNumericFr`), jamais de jour.
- Barre en `tone="primary"`.
- État « sans taux » inchangé dans cette PR : « - » avec le texte accessible « Progression non disponible », pas de barre.
- Pour une modalité sélectionnée, la fiche n'affiche pas le bloc.
- Conventions kpilote (communes et React) : pas de ternaire imbriqué, composant en `function` nommée, pas d'`export default`.
- Aucun test de composant ajouté.
- Ne pas commiter ni ouvrir de PR sans demande explicite. Message prévu : `feat(kpilote-webapp): fiche indicateur, bloc cible aligné sur la carte (PIL-2075)`.

## Review Focus

1. **Carte avec taux** : rendu identique à avant (titre « Cible », taux, barre bleue, « Objectif : … · MM/AAAA »). → Recette visuelle, tâche 2.
2. **Carte sans cible** : même emplacement, barre vide, « Cible non renseignée ». → Recette visuelle, tâche 2.
3. **Fiche sans cible, hors modalité** : le bloc apparaît désormais avec « Cible non renseignée » au lieu d'être absent. → Recette visuelle, tâche 2.
4. **Fiche avec une modalité sélectionnée** : aucun bloc « Cible », même si l'individu a un objectif. → Recette visuelle, tâche 2.
5. **Cible à 0 ou indicateur à la baisse** : « - », pas de barre, « Objectif : 0 … » visible. → Recette visuelle, tâche 2.

---

### Task 1 : composant `IndicateurCible`, branché sur la carte et la fiche

**Files:**
- Create: `apps/kpilote-webapp/src/components/indicateurs/IndicateurCible.tsx`
- Delete: `apps/kpilote-webapp/src/components/indicateurs/IndicateurCardCible.tsx`
- Delete: `apps/kpilote-webapp/src/components/indicateurs/IndicateurProgression.tsx`
- Modify: `apps/kpilote-webapp/src/components/indicateurs/IndicateurAvancement.tsx` (appel de la carte)
- Modify: `apps/kpilote-webapp/src/components/indicateurs/IndicateurSynthesePanel.tsx` (appel de la fiche)

**Interfaces:**
- Produces :
  ```ts
  type Cible = { tauxProgression: number | null; valeurCible: number; dateCible: string }
  export function IndicateurCible(props: { cible: Cible | null; unite: UniteIndicateurApiModel | null })
  ```
  `DernierTauxProgressionApiModel` et `TauxProgressionPointApiModel` sont tous deux assignables à `Cible`.

- [ ] **Step 1 : écrire `IndicateurCible`**

Les trois états partagent la même ossature : une ligne titre « Cible » + taux, une barre, une ligne de texte alignée à droite. Reprendre les classes de `IndicateurProgression` (mode `compact`) et de l'état vide de `IndicateurCardCible`. Les cas exclusifs passent par des composants locaux à retours anticipés, sans ternaire imbriqué.

| État | À droite du titre | Barre | Ligne du bas |
| --- | --- | --- | --- |
| `cible` avec taux | « 96 % » | `ProgressBar` primary, label « Progression vers l'objectif : 96 % » | « Objectif : 69,2 % · 12/2026 » |
| `cible` sans taux | « - » + `sr-only` « Progression non disponible » | aucune | « Objectif : 0 % · 12/2026 » |
| `cible === null` | « - » | piste vide `bg-primary/20`, `aria-hidden` | « Cible non renseignée » |

- [ ] **Step 2 : brancher la carte**

Dans `IndicateurAvancement.tsx`, `<IndicateurCardCible dernierTaux={dernierTaux} unite={unite} />` devient `<IndicateurCible cible={dernierTaux} unite={unite} />`.

- [ ] **Step 3 : brancher la fiche**

Dans `IndicateurSynthesePanel.tsx` : le bloc s'affiche quand aucune modalité n'est sélectionnée, avec `tauxProgression.items.at(-1) ?? null` comme cible. La variable `taux` disparaît. Le commentaire existant sur « Tous » est mis à jour (bloc « Cible »).

- [ ] **Step 4 : supprimer les deux anciens composants**

`git rm` des deux fichiers, puis vérifier qu'aucun import ne reste : `grep -rn "IndicateurCardCible\|IndicateurProgression" apps packages` ne renvoie rien.

- [ ] **Step 5 : vérifier**

Run : `pnpm exec prettier --write <fichiers modifiés>`, puis `pnpm -F @pilote/kpilote-webapp lint` et `pnpm -F @pilote/kpilote-webapp test`.
Expected : lint sans erreur, tests verts.

### Task 2 : recette visuelle (par Jordan)

- [ ] https://kpilote.modernisation.localhost/indicateurs : cartes avec cible, sans cible, et à la baisse (IND-023).
- [ ] https://kpilote.modernisation.localhost/indicateurs/IND-101 : bloc « Cible » bleu sous la valeur.
- [ ] https://kpilote.modernisation.localhost/indicateurs/IND-101?modalites=OP-ORANGE : pas de bloc « Cible ».
- [ ] https://kpilote.modernisation.localhost/indicateurs/IND-023 : « - », pas de barre, objectif visible.
