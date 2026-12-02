# Rapport détaillé : le tri, le filtre et la légende lisent le jalon

Date : 2026-12-02 · Taille : petite modification · Base : `dev`
Plan d'ensemble : PR 1 de `docs/superpowers/plans/2026-12-02-suppression-mandat-plan-pr.md` (suppression du mandat).

## Intention

Le taux « fin de mandat » (`chantier_territoire.taux_avancement_mandat`, exposé en `avancement.global`) est déprécié au profit des jalons annuels. Le rapport détaillé le lit encore à trois endroits :

- **le tri « avancement »** des chantiers (`RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2.ts:77`), qui est aussi le tri par défaut ;
- **le filtre d'alerte « taux non calculé »** (`rapport-detaille.tsx:193`). Le compteur de la même alerte lit `avancement.jalonParDefaut` (`Chantier.ts:32`), l'accueil aussi. La liste filtrée peut donc ne pas correspondre au nombre affiché ;
- **la légende des cartes d'avancement** : l'item « Territoire pour lequel la donnée n'est pas renseignée/disponible » dépend de `valeur` (le mandat), alors que la carte est coloriée avec `valeurAnnuelle` (le jalon sélectionné).

Cette PR fait lire le jalon à ces trois endroits. C'est surtout une correction de cohérence : sur la base démo, le taux mandat égale le taux du jalon 2026 dans 6 808 cas sur 6 910. Elle prépare la PR 8, qui supprimera `avancement.global` des contrats.

## Objectifs, non-objectifs, anti-objectifs

- Objectif : le rapport détaillé ne décide plus rien à partir du taux mandat (tri, filtre, légende).
- Objectif : la liste filtrée par une alerte correspond toujours au compteur de cette alerte, sur l'accueil comme sur le rapport détaillé.
- Objectif : des tests couvrent le tri et le filtre ; aucun n'existe aujourd'hui.
- Non-objectif : supprimer `avancement.global` des contrats, des agrégateurs ou des types (PR 8). En particulier, `global.moyenne` et `global.date` du bloc d'avancement (`rapport-detaille.tsx:284-294`) viennent du mandat mais ne sont affichés nulle part : ils restent pour la PR 8.
- Non-objectif : la clé `global` des props `AvancementChantier`, qui porte des statistiques du jalon (min, max, médiane).
- Non-objectif : migration Prisma, dbt, tendance (calculée sur le mandat jusqu'à la PR 14).
- Anti-objectif : changer le comportement de l'accueil au-delà du filtre mis en commun, qui doit y rester strictement identique.

## Décisions de Triko (2026-12-02)

- **Tri sur le jalon sélectionné** (`avancement.annuel`), comme le tri « avancement » de l'accueil (`RecupererChantiersAccessiblesEnLectureUseCaseV2.ts:75`). Le rapport détaillé reprend les paramètres d'URL de l'accueil (`sort`, `jalon`) : les deux pages gardent le même ordre, et on trie sur le taux affiché. Les autres tris du rapport (écart, date de mise à jour quantitative) lisent déjà le jalon sélectionné.
- **Filtre sur le jalon par défaut** (`avancement.jalonParDefaut`), comme le compteur et l'accueil (décidé dans le plan d'ensemble).
- **Légende : on corrige le hook partagé** `useCartographieAvancement`. Il décide de l'item « donnée non renseignée » avec `valeurAnnuelle`, la valeur qui colore déjà la carte. Le champ `valeur`, que plus personne ne lit, disparaît des types et de ses trois producteurs. Effet de bord accepté : sur la fiche conducteur, qui passe toujours `valeur: null`, l'item ne s'affiche plus que s'il manque vraiment un taux (aujourd'hui, il y est toujours).
- **Le filtre par alertes est mis en commun** entre l'accueil et le rapport détaillé, dans le domaine `Chantier`, à côté du compteur.

## Approches considérées

- **Filtre, mis en commun (retenue).** Une fonction du domaine sert aux deux pages, à côté du compteur. Elle se teste sans passer par `getServerSideProps`, et les deux listes ne peuvent plus diverger. Le code de l'accueil est remplacé par un appel, sans changement de comportement.
- **Filtre, rapport détaillé seul (écartée).** PR plus étroite, mais la copie de l'accueil reste, et c'est justement une copie qui a divergé du compteur.
- **Légende, rapport détaillé seul (écartée).** Passer le taux du jalon dans `valeur` sans toucher au hook. Pas d'effet sur la fiche conducteur, mais `valeur` aurait fait doublon avec `valeurAnnuelle` jusqu'à la PR 8, et le hook aurait gardé deux sources de vérité pour la même carte.
- **Tri, jalon par défaut (écartée).** Cohérent avec les compteurs, mais quand on consulte une autre année, l'ordre ne suit plus les taux affichés, et le rapport ne suit plus l'ordre de l'accueil.

## Ce qui change

1. **Tri** (`RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2.ts`) : le cas `"avancement"` lit `avancement.annuel`. Les chantiers sans taux restent en fin de liste, dans les deux sens.
2. **Filtre** :
   - nouvelle méthode statique `Chantier.filterByAlertes(chantiers, filtresAlertes, mailleChantier, territoireCode)` dans `src/server/chantiers/domain/Chantier.ts`, générique sur `ChantierRapportDetailleContrat | ChantierAccueilContratV2` comme `recupererStatistiqueListeChantier`. Elle reprend le bloc actuel : sans alerte sélectionnée, tous les chantiers ; sinon, ceux qui sont en alerte pour au moins une des alertes sélectionnées. L'alerte « taux non calculé » lit `avancement.jalonParDefaut` ;
   - `filtresAlertes` est typé `Record<TypeAlerteChantier, boolean>` ;
   - `rapport-detaille.tsx` et `index.tsx` appellent cette méthode à la place de leur bloc.
3. **Légende** :
   - `useCartographieAvancement.tsx:67` : `tousNonNull` teste `valeurAnnuelle` ;
   - `valeur` disparaît de `CartographieDonnéesAvancement` et de `AvancementsGlobauxTerritoriauxMoyensContrat` ;
   - les producteurs ne le renseignent plus : `rapport-detaille.tsx:415` et `:427`, `FicheConducteurHandler.ts:139`.
4. **Tests** :
   - **tri** : test d'intégration du use case (`src/server/chantiers/__tests__/usecases/RecupererChantiersAccessiblesEnLectureUseCaseRapportDetailleV2.integration.test.ts`), avec les fixtures `chantierIdentite`, `chantierTerritoire` et `chantierTerritoireJalon`. Des chantiers dont le taux mandat, le taux du jalon par défaut et le taux du jalon sélectionné sont dans des ordres différents : la liste suit le jalon sélectionné, et le chantier sans taux finit dernier ;
   - **filtre** : test unitaire de `Chantier.filterByAlertes` (`src/server/chantiers/__tests__/domain/Chantier.unit.test.ts`). Un chantier avec un taux mandat mais sans taux au jalon par défaut est retenu par l'alerte « taux non calculé », et l'inverse est écarté. Pour chaque alerte, la liste filtrée compte autant de chantiers que le compteur. Sans alerte sélectionnée, tous les chantiers sont rendus.

## Effet visible

- L'ordre des chantiers du rapport détaillé peut changer, et suit désormais celui de l'accueil.
- La liste filtrée par « taux non calculé » correspond au compteur.
- L'item « donnée non renseignée » de la légende des cartes ne s'affiche que si un territoire n'a pas de taux pour le jalon affiché (rapport détaillé et fiche conducteur).

## Mes choix, à vérifier à la lecture

- **Nom `filterByAlertes`** : verbe technique en anglais, vocabulaire métier en français, selon la règle de nommage.
- **Tests du filtre en unitaire** : la fonction est pure et ses six alertes se combinent ; un test unitaire avec un petit constructeur de chantier suffit et reste rapide. Le tri, lui, passe par le use case et la base, car il dépend de la façon dont le contrat est construit à partir des lignes de jalon.
- **Pas de test sur la légende** : les hooks de cartographie n'ont aucun test aujourd'hui, et le changement tient en une ligne.
- **Comparateur du tri inchangé** : il renvoie `1` quand les deux taux sont nuls (comparateur non symétrique). C'est préexistant, partagé avec l'accueil et sans effet visible ; on ne le corrige pas ici.

## Laissé au builder

- Le constructeur de chantier du test unitaire (champs minimaux, valeurs par défaut).
- Le ticket Jira (scope du commit, titre de la PR) : à demander à Triko au moment de commiter.
