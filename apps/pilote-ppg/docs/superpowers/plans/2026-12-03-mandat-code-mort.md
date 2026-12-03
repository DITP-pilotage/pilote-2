# PR 8 : retrait du code mort qui lit le mandat. Plan d'implémentation

> **Pour les agents :** sous-skill requis : superpowers:subagent-driven-development (recommandé) ou superpowers:executing-plans, pour exécuter ce plan tâche par tâche. Les étapes utilisent la syntaxe à cocher (`- [ ]`).

**Objectif :** l'app ne lit ni n'écrit plus rien des colonnes mandat que la PR 11 supprimera, sans aucun changement visible.

**Architecture :** que des suppressions, en trois commits qui passent chacun le lint :
1. la cartographie inatteignable ;
2. `avancement.global` et les champs chantier morts ;
3. le reste côté indicateur.

`tsc` est le filet principal : chaque champ retiré d'un type fait apparaître ses lecteurs. Pas de nouveau test : on retire du code jamais affiché, et les tests existants qui vérifient ces champs sont adaptés.

**Stack :** Next.js, TypeScript, Prisma, Vitest.

**Spec :** `docs/superpowers/specs/2026-12-03-mandat-code-mort-design.md`

Toutes les commandes se lancent depuis `apps/pilote-ppg`. Les chemins sont relatifs à ce dossier.

## Contraintes globales

- `schema.prisma`, les migrations, le seed e2e et les seeds d'evals ne bougent pas : c'est la PR 11.
- Les fixtures de tests qui **écrivent** dans les colonnes mandat restent. On ne retire que les **assertions** et les fixtures de **types** applicatifs (`DétailsIndicateur`, contrats) qui portent un champ supprimé.
- `tendance`, `tendance_int_index` et `*_valeur_precedente` restent lus là où ils sont affichés (PR 14).
- Textes, commentaires et messages de commit en français. Commits : `refactor(ppg): …`, sans ticket.
- Pas de commit sans l'accord explicite de Triko. Pas d'e2e sans son accord.
- Prettier uniquement sur les fichiers modifiés.

## Points à surveiller à la relecture

1. **Chantier non territorialisé, accordéon « Répartition géographique et évolution » :** l'`IndicateurEvolution` doit toujours s'afficher. Il vit dans la même branche `else` que la cartographie supprimée (tâche 1). Vérification : relecture du JSX.
2. **Rapport détaillé, bloc d'avancement :** la médiane, le minimum et le maximum nationaux, et les taux départemental et régional du jalon, restent affichés après le renommage `global` → `statistiques` (tâche 2). Vérification : `tsc`, plus la relecture de `rapport-detaille.tsx`.
3. **Taux moyen d'un territoire** (accueil, rapport détaillé, Albert) : il vient toujours de `annuel.moyenne` (tâche 2). Vérification : `agregateur.unit.test.ts` (cas annuels gardés) et `RecupererTauxAvancementTerritoireQuery.unit.test.ts`.
4. **Suppression d'une proposition :** `taux_avancement_proposition` des jalons est toujours remis à null (tâche 3). Vérification : `PrismaIndicateur.integration.test.ts` (assertion sur les jalons gardée).
5. **Ancienne URL `?carteIndG=avancementMandat` :** la page chantier s'ouvre toujours. Le loader nuqs ne lit plus ce paramètre, qui est donc ignoré (tâche 1). Vérification : relecture.

---

### Tâche 0 : préparer le worktree

- [ ] **Étape 1 :** `pnpm install` à la racine du dépôt, puis `pnpm exec dotenv run -f .env.test -- pnpm exec prisma generate` dans `apps/pilote-ppg`. Attendu : `node_modules/.prisma/client` existe.
- [ ] **Étape 2 :** `pnpm exec dotenv run -f .env.test -- pnpm lint`. Attendu : vert. C'est la référence avant toute modification.

### Tâche 1 : cartographie inatteignable (commit 1)

**Fichiers :**
- Supprimer : `src/client/components/_commons/Cartographie/CartographieAvecSelecteurIndicateur/` (les 4 fichiers).
- Modifier : `src/client/components/_commons/IndicateursChantier/Bloc/Détails/IndicateurDétails.tsx`, `src/client/components/_commons/IndicateursChantier/Bloc/IndicateurBloc.tsx`, `src/client/searchParams/chantierDetailSearchParams.ts`, `src/pages/chantier/[id]/[territoireCode].tsx`.

**Interfaces :**
- Produit : `IndicateurDétailsProps` sans `cartographieGaucheIndicateur` ni `cartographieDroiteIndicateur`. Le type `CartographieIndicateurType` n'existe plus.
- `pageChantier.useServerSidePropsContext()` n'expose plus ces deux clés. Son type est inféré de `getServerSideProps` : aucun fichier de contexte à toucher.

- [ ] **Étape 1 :** supprimer le dossier `CartographieAvecSelecteurIndicateur`.
- [ ] **Étape 2 :** dans `IndicateurDétails.tsx`, retirer :
  - l'import de `CartographieAvecSelecteurIndicateur` ;
  - le type exporté `CartographieIndicateurType` ;
  - les deux props et leur déstructuration ;
  - les deux `useQueryState` (`carteIndG` avec le défaut `"avancementMandat"`, et `carteIndD`), ainsi que les imports `nuqs` devenus inutiles ;
  - dans la branche `else`, le bloc `futOuvert && (donnéesCartographieAvancementTerritorialisées || donnéesCartographieValeurAvancementTerritorialisées || chantierEstTerritorialisé) ? <>…</> : null` (les deux sections de carte et leur `ComparaisonTerritoiresIndicateur`).

  **Garder** le bloc `futOuvert && detailIndicateurDuTerritoire ? <section>…<IndicateurEvolution … /></section> : null` et son conteneur.
- [ ] **Étape 3 :** `IndicateurBloc.tsx` : retirer `cartographieDroiteIndicateur` et `cartographieGaucheIndicateur` de la déstructuration du contexte (l.44-45) et de l'appel à `IndicateurDétails` (l.371-372).
- [ ] **Étape 4 :** page `chantier/[id]/[territoireCode].tsx` : retirer les deux constantes (l.47-48) et les deux props renvoyées (l.235-236). `chantierDetailSearchParams.ts` : retirer `cartographieIndicateurTypes`, `carteIndG` et `carteIndD`.
- [ ] **Étape 5 :** `git grep -n -E "carteInd|cartographie(Gauche|Droite)Indicateur|CartographieIndicateurType|CartographieAvecSelecteurIndicateur|avancementMandat" -- src tests`. Attendu : aucun résultat.
- [ ] **Étape 6 :** `pnpm exec prettier --write` sur les fichiers modifiés, puis `pnpm exec dotenv run -f .env.test -- pnpm lint`. Attendu : vert.
- [ ] **Étape 7 :** `pnpm test:client`. Attendu : vert.
- [ ] **Étape 8 (avec l'accord de Triko) :** commit `refactor(ppg): retire la cartographie inatteignable du détail des indicateurs`.

### Tâche 2 : `avancement.global` et les champs chantier morts (commit 2)

**Fichiers :**
- Types partagés : `src/shared/chantier/avancement/Avancement.interface.ts`, `src/shared/territoire/Territoire.interface.ts`, `src/shared/indicateur/DetailsIndicateur.interface.ts`.
- Serveur, chantier :
  - `src/server/chantiers/app/contrats/ChantierContrat.ts`, `ChantierAccueilContratV2.ts`, `ChantierRapportDetailleContratV2.ts` ;
  - `src/server/chantiers/domain/PrismaChantier.ts` ;
  - `src/server/chantiers/infrastructure/adapters/PrismaChantierRepository.ts` (`chantierTerritoireSelect`) ;
  - `src/server/chantiers/infrastructure/sql/ChantierSQLRepository.ts` ;
  - `src/server/chantiers/domain/agregateurListeChantiers/agregateur.ts` et `agregateur.interface.ts`.
- Serveur, indicateur : `src/server/chantiers/domain/DetailsIndicateurs.ts`, `src/server/chantiers/infrastructure/adapters/PrismaIndicateurRepository.ts` (deux convertisseurs), `src/server/chantiers/infrastructure/sql/IndicateurSQLRepository.ts`.
- Client :
  - `src/client/utils/chantier/agrégateurRapportDetaille/agrégateur.ts` et `agrégateur.interface.ts` ;
  - `src/pages/accueil/chantier/[territoireCode]/rapport-detaille.tsx` ;
  - `src/client/components/PageRapportDétaillé/AvancementChantierRapportDetaille.tsx` ;
  - `src/client/components/PageChantier/AvancementChantier/AvancementChantier.tsx` ;
  - supprimer `src/client/components/PageChantier/AvancementChantier.ts`.
- Tests :
  - `src/server/chantiers/domain/agregateurListeChantiers/agregateur.unit.test.ts` ;
  - `src/server/chantiers/__tests__/query/RecupererTauxAvancementTerritoireQuery.unit.test.ts` ;
  - `src/server/chantiers/__tests__/domain/Chantier.unit.test.ts` ;
  - `src/server/chantiers/infrastructure/sql/IndicateurSQLRepository.integration.test.ts` ;
  - `src/client/components/_commons/IndicateursChantier/Bloc/TableauValeursIndicateur.integration.test.tsx`.

**Interfaces :**
- Produit :
  - `interface Avancement { annuel: number | null }` ;
  - `DonneesComparaisonDuTauxDAvancementType.ppgTauxDAvancementValeurPrecedente: number | null` ;
  - `TerritoireDonnées` sans `avancementPrécédent`, `dateDeMàjDonnéesQuantitatives` ni `dateTauxAvancementPrecedent`.
- Agrégateur serveur : `RepartitionAvancements = { annuel: { moyenne: number | null } }`.
- Agrégateur client :
  - `RépartitionAvancementsMaille = { annuel: { moyenne: number | null } }` ;
  - `RépartitionAvancementsTerritoire = { annuel: { avancement: number | null; date: string | null } }`.
- `AvancementChantierRapportDetaille`, et la prop `avancements` de `AvancementChantier` sous la même forme :

  ```ts
  nationale: {
    statistiques: { médiane: number | null; minimum: number | null; maximum: number | null };
    annuel: { moyenne: number | null; date: string | null };
  };
  departementale: { annuel: { moyenne: number | null; date: string | null } };
  regionale: { annuel: { moyenne: number | null; date: string | null } };
  ```

  Dans le composant, `médiane`, `minimum` et `maximum` gardent leur type actuel, `number | null | undefined`.

- [ ] **Étape 1 : types partagés.** `Avancement` perd `global`. `ppgTauxDAvancementValeurPrecedente` passe en `number | null`. `TerritoireDonnées` perd `avancementPrécédent`, `dateDeMàjDonnéesQuantitatives` et `dateTauxAvancementPrecedent`.
- [ ] **Étape 2 : contrats chantier.**
  - `ChantierContrat.ts` : retirer, aux trois mailles, `avancement.global`, `avancementPrécédent`, `dateDeMàjDonnéesQuantitatives` et `dateTauxAvancementPrecedent`.
  - `ChantierAccueilContratV2.ts` : retirer `global` de `TerritoireAvancementAccueilContrat`, de `chantierTerritoireVide` et des deux présentateurs.
  - `ChantierRapportDetailleContratV2.ts` : retirer `global` de `TerritoireAvancementRapportDetailleContrat` et des trois constructions (l.198, 276, 314). `avancementPrecedent` est retypé `number | null`.
- [ ] **Étape 3 : lecture Prisma chantier.** Retirer `ecart`, `date_taux_avancement_mandat` et `taux_avancement_mandat` de `EntreePrismaChantierTerritoire` (`PrismaChantier.ts`) et de `chantierTerritoireSelect`. Retirer `taux_avancement_mandat` du select de `ChantierSQLRepository`, ainsi que `global` de son mapping.
- [ ] **Étape 4 : agrégateur serveur.** Ne garder que le calcul de `annuel.moyenne`, par territoire et par maille. Les imports `calculerMediane`, `valeurMaximum` et `valeurMinimum` deviennent inutiles.
- [ ] **Étape 5 : `agregateur.unit.test.ts`.**
  - Dans chaque fixture, `avancement` devient `{ annuel: … }`.
  - Dans chaque `toStrictEqual`, ne garder que `annuel`. Les valeurs attendues sont inchangées : 70, 60, null, null, null, `(50 + 70 + 80) / 3`, null.
  - Supprimer le cas « Calcule la médiane comme moyenne des deux valeurs médianes pour un nombre pair », qui ne vérifiait que la médiane mandat.
  - Renommer le cas « Calcule correctement moyenne, médiane, min, max » en « Calcule la moyenne annuelle ».

  `RecupererTauxAvancementTerritoireQuery.unit.test.ts` : la fonction `repartition` ne renvoie plus que `annuel`.
- [ ] **Étape 6 : indicateur.**
  - Retirer `avancement.global` des deux convertisseurs de `PrismaIndicateurRepository` (l.1090 et 1219) et de `IndicateurSQLRepository` (l.133). `DétailsIndicateur.avancement` et `DetailsIndicateur.avancement` restent de type `Avancement`.
  - `IndicateurSQLRepository.integration.test.ts` : retirer `global: null` des trois `toMatchObject`.
  - `TableauValeursIndicateur.integration.test.tsx` : la fixture passe à `avancement: { annuel: 64 }`.
- [ ] **Étape 7 : agrégateur client et rapport détaillé.**
  - L'agrégateur client et son interface perdent `global`, aux données brutes comme aux répartitions. Seuls `annuel.moyenne` (maille) et `annuel` (territoire) restent.
  - `rapport-detaille.tsx` : les deux fonctions d'aide n'ont plus de paramètre et lisent `annuel`. L'objet poussé prend la forme de l'interface ci-dessus. `nationale.statistiques` vient de `avancementsStatistique` (médiane, minimum, maximum).
  - `AvancementChantierRapportDetaille.tsx` et `AvancementChantier.tsx` : nouvelle forme. Les trois lectures `avancements.nationale.global.{maximum,médiane,minimum}` (l.237-301) deviennent `avancements.nationale.statistiques.…`.
  - Supprimer `PageChantier/AvancementChantier.ts`.
- [ ] **Étape 8 : `Chantier.unit.test.ts`.** Retirer `global` des quatre objets `avancement` (l.41, 98, 126, 133).
- [ ] **Étape 9 :** `git grep -n -E "taux_avancement_mandat\b|date_taux_avancement_mandat\b" -- src ':!src/database' ':!**/__tests__/**' ':!**/*.test.ts' ':!**/*.test.tsx'`. Attendu : il ne reste que `PrismaIndicateurRepository.ts` (select de `recupererPourExports`, tâche 3), `DetailsIndicateurs.ts`, `DetailsIndicateur.interface.ts` et `IndicateurSQLRepository.ts` (clé d'historique, tâche 3).
- [ ] **Étape 10 :** prettier sur les fichiers modifiés, puis lint. Attendu : vert.
- [ ] **Étape 11 :** `pnpm test:client`, puis `pnpm exec dotenv run -f .env.test -- pnpm test:server`. Attendu : vert.
- [ ] **Étape 12 (avec l'accord de Triko) :** commit `refactor(ppg): retire le taux d'avancement mandat des contrats chantier et des agrégateurs`.

### Tâche 3 : le reste côté indicateur (commit 3)

**Fichiers :**
- Types : `src/shared/indicateur/DetailsIndicateur.interface.ts`, `src/server/chantiers/domain/DetailsIndicateurs.ts`, `src/server/chantiers/app/contrats/DetailsIndicateursTerritoireContrat.ts`, `src/server/chantiers/domain/HistoriqueIndicateurPourExport.ts`.
- Lecture : `src/server/chantiers/infrastructure/adapters/PrismaIndicateurRepository.ts`, `src/server/chantiers/infrastructure/sql/IndicateurSQLRepository.ts`.
- Écriture : `src/server/indicateur-territoire-valeur-evenement/infrastructure/PrismaIndicateurRepository.ts`.
- Divers : `src/client/components/_commons/IndicateursChantier/Bloc/BaseLignesPropositionValeurAvancement.tsx:101`, `prd/LLM_SYNTHESE_RESULTATS.md:258`.
- Tests :
  - `src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts` ;
  - `src/server/chantiers/infrastructure/sql/IndicateurSQLRepository.integration.test.ts` ;
  - `src/server/indicateur-territoire-valeur-evenement/__tests__/infrastructure/PrismaIndicateur.integration.test.ts` ;
  - `src/client/components/_commons/IndicateursChantier/Bloc/TableauValeursIndicateur.integration.test.tsx`.

**Interfaces :**
- Produit :
  - `DétailsIndicateur` et `DetailsIndicateur` sans `valeurCible` ni `dateValeurCible` ;
  - la proposition sans `tauxAvancement` ;
  - `HistoriqueValeur` et `historique_valeurs` sans la clé `taux_avancement_mandat` ;
  - `HistoriqueIndicateurPourExport` sans `valeurCible` ni `dateValeurCible`. Ses champs `valeurCibleAnnuelle` / `dateValeurCibleAnnuelle`, aujourd'hui typés `DétailsIndicateur["valeurCible"]` / `["dateValeurCible"]`, deviennent `DétailsIndicateur["valeurCibleAnnuelle"]` / `["dateValeurCibleAnnuelle"]`.

- [ ] **Étape 1 : types.** Retirer les champs ci-dessus des quatre fichiers de types. Dans `DetailsIndicateursTerritoireContrat.ts`, retirer les lignes `valeurCible` et `dateValeurCible` (l.27-28).
- [ ] **Étape 2 : `PrismaIndicateurRepository` (chantiers).**
  - `recupererPourExports` : retirer les cinq colonnes mandat du select d'`indicateur_territoire` (l.195-199), ainsi que `taux_avancement_mandat` et `ecart` du select de `chantier_territoire` (l.250 et 256).
  - `récupérerHistoriquePourExports` : retirer `valeur_cible_mandat` / `date_valeur_cible_mandat` du select (l.592-593), et `valeurCible` / `dateValeurCible` du mapping (l.713-716).
  - Convertisseurs : retirer `dateValeurCible` et `valeurCible` (l.1052-1053, 1071-1073, 1210-1211).
  - `recupererPropositionValeurAvancement` : retirer `tauxAvancement` (l.1308).
- [ ] **Étape 3 : `IndicateurSQLRepository`.** Retirer `valeurCible` et `dateValeurCible` (l.124-125), ainsi que la clé `taux_avancement_mandat` de `historique_valeurs` (l.29).
- [ ] **Étape 4 : écriture.** `supprimerTauxAvancementProposition` ne garde que l'`updateMany` sur `indicateur_territoire_jalon`. Dans `PrismaIndicateur.integration.test.ts`, retirer l'assertion `indicateurTerritoire?.taux_avancement_mandat_proposition` (l.106-108), et la lecture d'`indicateurTerritoire` si elle ne sert plus. La fixture `taux_avancement_mandat_proposition: 10` reste.
- [ ] **Étape 5 : tests.**
  - `PrismaIndicateurRepository.integration.test.ts` : retirer la clé `tauxAvancement: null` des neuf `proposition` attendues (l.407, 537, 677, 817, 1279, 2993, 3203, 3839, et les éventuelles suivantes que `tsc` ou Vitest signaleront). Ne pas toucher `valeurCible` de `recupererPourExports` (l.7270) ni de `listerParIndicId` (l.131-178) : ils viennent du jalon.
  - `IndicateurSQLRepository.integration.test.ts` : retirer `dateValeurCible` (et `valeurCible` s'il y figure) des `toMatchObject`.
  - `TableauValeursIndicateur.integration.test.tsx` : retirer `valeurCible` et `dateValeurCible` de la fixture, et renommer le premier test en « affiche les valeurs du jalon sous des libellés portant le jalon ».
- [ ] **Étape 6 : divers.**
  - Commentaire de `BaseLignesPropositionValeurAvancement.tsx:101` → `{/* Valeur et date de la proposition de valeur d'avancement */}`.
  - `prd/LLM_SYNTHESE_RESULTATS.md` : supprimer la puce `global` (l.258) et passer « trois valeurs » à « deux valeurs » (l.255).
- [ ] **Étape 7 : grep final.**

  ```bash
  git grep -n -E "taux_avancement_mandat\b|date_taux_avancement_mandat\b|valeur_cible_mandat|date_valeur_cible_mandat|valeur_actuelle_mandat|date_valeur_actuelle_mandat|taux_avancement_mandat_proposition" -- . ':!src/database/prisma/migrations' ':!tests/seed' ':!docs/superpowers'
  ```

  Attendu : seulement `src/database/prisma/schema.prisma`, `evals/seeds.ts`, `evals/3-scenarios/seedTerritoire.ts` et des fichiers de tests (fixtures).

  `git grep -n -w ecart -- src/server ':!**/__tests__/**' ':!**/*.test.ts'` : aucune lecture de `chantier_territoire.ecart`. Les écarts du jalon et ceux d'Albert restent.
- [ ] **Étape 8 :** prettier, puis lint, `pnpm test:client` et `pnpm exec dotenv run -f .env.test -- pnpm test:server`. Attendu : tout vert.
- [ ] **Étape 9 (avec l'accord de Triko) :** commit `refactor(ppg): retire les dernières lectures du mandat côté indicateur`.

### Tâche 4 : relecture

- [ ] **Étape 1 :** relecture indépendante de tout le diff depuis ec1775e41, au regard de la spec et des « Points à surveiller ».
- [ ] **Étape 2 :** demander à Triko s'il faut lancer les e2e.
