# Mode tuile des indicateurs sans mandat

Date : 2026-12-02 · Taille : petite modification · Base : `dev` · PR 2 du plan « Suppression du mandat » (`2026-12-02-suppression-mandat-plan-pr.md`)

## Intention

Les taux, valeurs et cibles « fin de mandat » sont dépréciés au profit des jalons annuels. On supprimera les colonnes mandat d'`indicateur_territoire` (PR 11), après le nettoyage du code mort (PR 8). Avant cela, plus aucun écran ne doit lire le mandat.

En mode tuile, `TableauValeursIndicateur` affiche encore deux lignes tirées du mandat. Le mode tuile, c'est :

- la page chantier sous le point de rupture `sm` (via `indicateurBlocIndicateurTuile`) ;
- le rapport détaillé en tuile et à l'impression.

Les deux lignes en cause :

- « Cible 2026 » affiche `valeurCible` et `dateValeurCible`, la cible mandat ;
- « Avancement 2026 » affiche `avancement.global`, le taux mandat.

La comparaison territoriale de la page chantier dépend aussi en partie du taux mandat.

## Constat

- Les autres lignes de la tuile lisent déjà le jalon de la page : la valeur d'avancement, la cible (`valeurCibleAnnuelle`) et le taux (`avancement.annuel`). Leurs libellés lisent pourtant l'année en cours (`now.getFullYear()`). Sur le jalon 2025, on lit donc « Cible 2026 » au-dessus d'une cible 2025. En desktop, les libellés suivent déjà le jalon : « DONNÉES À ÉCHÉANCE {jalon} » sur la page chantier, « Cible {jalon} » dans le rapport détaillé.
- La ligne « Cible {année} » n'affiche sa date que si la date de la cible **mandat** est renseignée :
  - si la cible mandat a une date et pas la cible du jalon, la cellule affiche « () » ;
  - dans le cas inverse, la date manque.
- `useIndicateurDétails` affiche le bloc de comparaison territoriale si un territoire a un taux mandat (`avancement.global`), ou une valeur d'avancement du jalon, ou si le chantier est territorialisé (la page chantier est toujours en mode `widget`). Le bloc charge ses données sur le jalon de la page.

## Objectifs, non-objectifs, anti-objectifs

- Objectif : la tuile ne lit plus rien du mandat, et ses libellés portent l'année du jalon affiché.
- Objectif : la date de la cible suit la cible du jalon.
- Objectif : la condition d'affichage de la comparaison territoriale ne lit plus le mandat.
- Non-objectif (PR 8) : retirer `valeurCible`, `dateValeurCible`, `avancement.global` ou `valeurAvancementMandat` des types, contrats et repositories. Même chose pour la branche inatteignable `CartographieAvecSelecteurIndicateur` et `useCartographieAvancementIndicateur`, et pour la valeur par défaut `"avancementMandat"`.
- Non-objectif (PR 6) : le parcours PVA, qui lit `valeurAvancementMandat` dans `IndicateurBloc.tsx`.
- Non-objectif : toute migration ou modification dbt.
- Anti-objectif : changer les valeurs affichées en desktop.

## Décisions de Triko

- **Libellés sur le jalon affiché** : « Cible {jalon} » et « Avancement {jalon} », comme en desktop.
- **Pas de ticket Jira** : le commit aura le scope `ppg`, et le titre de la PR ne citera pas de ticket.

## Approches

- **A. Passer `jalon` en prop à `TableauValeursIndicateur` (retenue).** Les deux appelants connaissent le jalon : la tuile par `useBlocIndicateurContext`, le rapport détaillé par sa prop `jalon`. Le composant reste un affichage pur, simple à tester.
- **B. Le composant lit lui-même le jalon dans un contexte.** Écartée : la page chantier et le rapport détaillé n'ont pas de contexte commun. Il faudrait en créer un, ou lire `useBlocIndicateurContext`, qui n'existe pas dans le rapport détaillé.
- **C. Supprimer le terme sur le taux dans `useIndicateurDétails`** plutôt que de le passer sur `annuel`. Un taux du jalon suppose une valeur d'avancement du jalon, donc le terme est presque redondant. Écartée : la PR 8 traitera ce hook avec la branche inatteignable qui le lit aussi. Ici, on s'en tient à l'échange `global` → `annuel` demandé par le plan.

## Ce qui change

1. `TableauValeursIndicateur.tsx` :
   - suppression des lignes « Cible 2026 » et « Avancement 2026 » ;
   - la date de la ligne cible est testée sur `dateValeurCibleAnnuelle` ;
   - nouvelle prop `jalon: number`, et libellés « Cible {jalon} » et « Avancement {jalon} » ;
   - `useNow`, `valeurCible` et `dateValeurCible` ne sont plus lus.
2. `indicateurBlocIndicateurTuile.tsx` lit `jalon` dans `useBlocIndicateurContext` et le transmet.
3. `PageRapportDétaillé/…/Bloc/IndicateurBloc.tsx` transmet sa prop `jalon`.
4. `useIndicateurDétails.ts` remplace `avancement.global` par `avancement.annuel`.

**Effet visible** : en mobile et à l'impression du rapport détaillé, la tuile passe de six à quatre lignes, avec l'année du jalon dans les libellés. Un indicateur d'un chantier non territorialisé, avec un taux mandat mais aucune donnée sur le jalon affiché, ne montre plus le bloc de comparaison : celui-ci n'aurait de toute façon rien eu à montrer sur ce jalon.

## Tests

Test d'intégration client `TableauValeursIndicateur.integration.test.tsx` (Testing Library, projet Vitest `client`) :

- **contenu des lignes** : un jeu de données dont le mandat est renseigné, avec des valeurs différentes de celles du jalon. On attend `toEqual([...])` sur les en-têtes et cellules des lignes : quatre lignes, libellés sur le jalon, aucune valeur mandat ;
- **cible du jalon sans date** : la date mandat est renseignée, la date du jalon ne l'est pas. La cellule n'affiche que la valeur, sans « () ».

Pas de test sur `useIndicateurDétails` : c'est une ligne sans logique propre, et la PR 8 le réécrira.

## Laissé au développeur

- Comment extraire le contenu des lignes dans le test (`getAllByRole("row")` puis texte des cellules).
- Vérifier le rendu en largeur mobile dans le navigateur intégré, si l'app se lance en local.
