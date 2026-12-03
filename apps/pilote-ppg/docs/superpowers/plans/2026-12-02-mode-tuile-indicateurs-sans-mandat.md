# Mode tuile des indicateurs sans mandat : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objectif** : la tuile des indicateurs (`TableauValeursIndicateur`) et la condition d'affichage de la comparaison territoriale ne lisent plus le mandat. Les libellés de la tuile portent l'année du jalon affiché.

**Architecture** :

- `TableauValeursIndicateur` reçoit le jalon en prop, au lieu de lire l'année en cours.
- Les deux appelants le transmettent : la tuile de la page chantier depuis `useBlocIndicateurContext`, le rapport détaillé depuis sa prop `jalon`.
- `useIndicateurDétails` teste `avancement.annuel` au lieu d'`avancement.global`.

**Stack** : React 18, TypeScript, Vitest (projet `client`, jsdom), Testing Library.

**Spec** : `docs/superpowers/specs/2026-12-02-mode-tuile-indicateurs-sans-mandat-design.md`

## Contraintes globales

- Textes, commentaires et noms de tests en français. Noms de variables d'au moins trois caractères.
- Dans les tests, `expect(result).toEqual([...])` plutôt que `toHaveLength` suivi d'un accès par index. Pas de commentaire autre que given / when / then.
- On ne retire pas `valeurCible`, `dateValeurCible`, `avancement.global` ni `valeurAvancementMandat` des types (PR 8).
- Prettier uniquement sur les fichiers modifiés.
- **Aucun commit sans demande explicite de Triko.** Scope `ppg`, pas de ticket.

## Points d'attention en revue

1. Cible du jalon sans date alors que la cible mandat en a une : la cellule ne doit pas afficher « () ». Couvert par le test 2 de la tâche 1.
2. Mandat renseigné avec des valeurs différentes du jalon : aucune valeur mandat ne doit apparaître. Couvert par le test 1 de la tâche 1.
3. Jalon différent de l'année en cours (jalon 2025 consulté en 2026) : les libellés doivent porter le jalon. Couvert par le test 1, avec un jalon fixé à 2025.
4. Impression du rapport détaillé : le jalon doit être transmis à la tuile. Vérifié par `tsc`, puisque la prop est obligatoire.
5. Taux du jalon null sur tous les territoires alors que le taux mandat est renseigné : la comparaison ne s'affiche que par la valeur d'avancement ou la territorialisation du chantier. Pas de test (décision de la spec).

---

### Tâche 1 : `TableauValeursIndicateur` sans mandat, libellés sur le jalon

**Fichiers** :

- Modifier : `src/client/components/_commons/IndicateursChantier/Bloc/TableauValeursIndicateur.tsx`
- Modifier : `src/client/components/_commons/IndicateursChantier/Bloc/indicateurBlocIndicateurTuile.tsx`
- Modifier : `src/client/components/PageRapportDétaillé/Chantier/IndicateursRapportDetaille/Bloc/IndicateurBloc.tsx` (appel l.81-85)
- Créer : `src/client/components/_commons/IndicateursChantier/Bloc/TableauValeursIndicateur.integration.test.tsx`

**Interfaces** :

- Produit : `TableauValeursIndicateur({ données, territoireNom, jalon, modeImpression? }: { données: DétailsIndicateur; territoireNom: string; jalon: number; modeImpression?: boolean })`.

- [ ] **Étape 1 : écrire les tests qui échouent**

Le jeu de données est un `DétailsIndicateur` complet, construit par une fonction locale `créerDétailsIndicateur(surcharge: Partial<DétailsIndicateur>)`. Les dates sont en milieu de mois, pour ne pas dépendre du fuseau. Il n'y a pas d'unité et les nombres restent sous 1 000, pour ne pas dépendre de la locale. Pour lire le contenu des lignes : `screen.getAllByRole("row").map((ligne) => Array.from((ligne as HTMLTableRowElement).cells).map((cellule) => cellule.textContent))`.

Valeurs de base : `valeurInitiale: 10` au `2020-06-15`, `valeurAvancement: 42` au `2025-06-15`, `valeurCibleAnnuelle: 60` au `2025-12-15`, `avancement: { annuel: 64, global: 88 }`, `valeurCible: 90` au `2026-12-15`.

```tsx
test("affiche les valeurs du jalon sous des libellés portant le jalon, sans le mandat", () => {
  render(
    <TableauValeursIndicateur
      données={créerDétailsIndicateur({})}
      jalon={2025}
      territoireNom="Finistère"
    />,
  );

  expect(lireLignes()).toEqual([
    ["Territoire", "Finistère"],
    ["Valeur initiale", "10(06/2020)"],
    ["Valeur d'avancement", "42(06/2025)"],
    ["Cible 2025", "60(12/2025)"],
    ["Avancement 2025", "64 %"],
  ]);
});

test("n'affiche pas de date de cible quand la cible du jalon n'en a pas", () => {
  render(
    <TableauValeursIndicateur
      données={créerDétailsIndicateur({ dateValeurCibleAnnuelle: null })}
      jalon={2025}
      territoireNom="Finistère"
    />,
  );

  expect(lireLignes()).toContainEqual(["Cible 2025", "60"]);
});
```

Si le texte de `ProgressBar` diffère de « 64 % », alignez l'attendu sur son rendu réel. Ne changez pas `ProgressBar`.

- [ ] **Étape 2 : vérifier que les tests échouent**

Commande : `pnpm exec vitest run --project client src/client/components/_commons/IndicateursChantier/Bloc/TableauValeursIndicateur.integration.test.tsx`
Attendu : ÉCHEC. Le test 1 trouve six lignes et « Cible 2026 ». Le test 2 trouve « 60() ».

- [ ] **Étape 3 : modifier `TableauValeursIndicateur`**

- Ajouter la prop `jalon: number`. Libellés `` `Cible ${jalon}` `` et `` `Avancement ${jalon}` ``.
- Supprimer `useNow` et son import.
- Supprimer les lignes « Cible 2026 » et « Avancement 2026 » (dernières `Table.Row`), ainsi que `valeurCible`, `dateValeurCible` et l'import de `ProgressBar` s'il ne sert plus. Il sert encore pour « Avancement {jalon} ».
- Ligne cible : la condition de la date devient `dateValeurCibleAnnuelle !== null`.

- [ ] **Étape 4 : transmettre le jalon depuis les appelants**

- `indicateurBlocIndicateurTuile.tsx` : `const { detailIndicateurDuTerritoire, jalon } = useBlocIndicateurContext();` puis `jalon={jalon}`.
- Rapport détaillé `IndicateurBloc.tsx` : `jalon={jalon}`, qui vient de la prop du composant.

- [ ] **Étape 5 : vérifier que les tests passent**

Même commande qu'à l'étape 2. Attendu : 2 tests réussis.

- [ ] **Étape 6 : commit (uniquement sur demande de Triko)**

---

### Tâche 2 : la comparaison territoriale ne dépend plus du taux mandat

**Fichiers** :

- Modifier : `src/client/components/_commons/IndicateursChantier/Bloc/Détails/useIndicateurDétails.ts:10`

**Interfaces** : inchangées (`donnéesCartographieAvancementTerritorialisées`, `donnéesCartographieValeurAvancementTerritorialisées`).

- [ ] **Étape 1 : remplacer `détailsIndicateur.avancement.global != null` par `détailsIndicateur.avancement.annuel != null`**

Pas de test (décision de la spec : une ligne sans logique, réécrite par la PR 8).

- [ ] **Étape 2 : vérifier qu'il ne reste aucune lecture du mandat dans les fichiers touchés**

Commande : `grep -n "avancement.global\|valeurCible\b\|dateValeurCible\b\|useNow" <les cinq fichiers des tâches 1 et 2>`
Attendu : aucune ligne.

---

### Tâche 3 : vérification

- [ ] **Étape 1 : lint**

Commande : `pnpm exec prettier --write <fichiers modifiés et créés>` puis `pnpm lint`.
Attendu : aucune erreur.

- [ ] **Étape 2 : tests client**

Commande : `pnpm test:client`
Attendu : tout passe.

- [ ] **Étape 3 : rendu mobile**

Si l'app se lance en local, ouvrir une page chantier en largeur mobile (375 px) dans le navigateur intégré. Vérifier que la tuile d'un indicateur affiche quatre lignes après l'en-tête, avec l'année du jalon dans les libellés, puis faire une capture. Sinon, le signaler dans le compte rendu.
