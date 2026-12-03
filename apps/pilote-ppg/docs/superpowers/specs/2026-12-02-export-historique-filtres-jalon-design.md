# Export historique des indicateurs : filtres « chantiers signalés » sur le jalon

Date : 2026-12-02
Statut : validé
Plan d'ensemble : PR 3 du plan « Suppression du mandat » (`docs/superpowers/plans/2026-12-02-suppression-mandat-plan-pr.md`, non versionné)

## Intention

Les colonnes « mandat » (taux, valeurs et cibles de fin de mandat) sont dépréciées au profit des jalons annuels, puis seront supprimées (PR 11). Pour que la migration soit possible, plus aucun écran, filtre ni export ne doit lire ces colonnes.

L'export CSV de l'historique des indicateurs (`/api/export/historique-indicateurs`) a déjà ses colonnes sur le jalon sélectionné. En revanche, ses filtres « chantiers signalés » lisent encore le mandat. Un utilisateur qui coche « en écart » sur l'accueil obtient alors un export qui ne correspond ni au compteur affiché, ni à l'export des indicateurs pour les mêmes filtres.

## Ce qui change

`PrismaIndicateurRepository.récupérerHistoriquePourExports` alimente trois champs du filtre à partir du mandat. Ils passent sur le **jalon par défaut** :

| Champ | Aujourd'hui | Demain |
|---|---|---|
| `chantierEcart` (alerte « écart ») | `chantier_territoire.ecart` | `chantier_territoire_jalon.ecart` du jalon par défaut |
| `chantierAvancementGlobal` → `chantierAvancementJalonParDefaut` (alerte « taux non calculé ») | `chantier_territoire.taux_avancement_mandat` | `chantier_territoire_jalon.taux_avancement` du jalon par défaut |
| `chantierAUnTauxAvancementDepartemental` (alerte « absence de taux départemental ») | un territoire départemental applicable a un `taux_avancement_mandat` | un territoire départemental applicable a un taux sur le jalon par défaut |

Le jalon par défaut est l'année donnée par `getAnneeDateDeBascule(new Date(), configuration().dateBasculeAffichageValeursAnneePrecedente)`.

## Décisions

- **Jalon par défaut, pas le jalon sélectionné** (décision de l'utilisateur). Les compteurs de l'accueil (`Chantier.recupererStatistiqueListeChantier`, `GetChantiersSignalesQuery`), l'export des chantiers et l'export des indicateurs calculent tous ces alertes sur le jalon par défaut. Le jalon sélectionné ne sert qu'aux colonnes. Le filtre de l'export historique suit donc la même règle, quel que soit le jalon choisi.
- **Approche A** (décision de l'utilisateur), détaillée ci-dessous.

## Approches envisagées

- **A. Reprendre la logique de l'export des indicateurs dans `récupérerHistoriquePourExports`** (retenue). La requête charge `chantier_territoire_jalon` du jalon par défaut, à la fois pour le territoire de la ligne et pour tous les territoires du chantier. Le handler calcule le jalon par défaut, comme `ExportCSVChantierHandler`, et le transmet au use case puis au repository. Le test ne dépend pas de la date du jour.
- **B. Comme A, avec le jalon par défaut calculé dans le use case**, comme `ExportCsvDesIndicateursUseCase`. Copie plus fidèle, mais le test d'intégration dépendrait de la date du jour, ou il faudrait figer l'horloge.
- **C. Une fonction partagée par les deux exports** pour calculer ces champs. Moins de doublons, mais on touche l'export des indicateurs, qui marche et sort du périmètre. Ce nettoyage relève de la PR 8.

## Objectifs

- `récupérerHistoriquePourExports` ne sélectionne plus `chantier_territoire.ecart` ni `chantier_territoire.taux_avancement_mandat`.
- Les trois alertes listées ci-dessus filtrent sur le jalon par défaut.
- Un test d'intégration couvre le filtrage « chantiers signalés » de bout en bout : use case et vrai repository.

## Hors périmètre

- `valeurCible` et `dateValeurCible` de `HistoriqueIndicateurPourExport`, ainsi que leur select `valeur_cible_mandat` et `date_valeur_cible_mandat`. Ces champs ne sont jamais lus, et la PR 8 les supprimera.
- L'alerte « en baisse » : `tendance` reste calculée sur le mandat jusqu'à la PR 14.
- La suppression des colonnes en base (PR 11) et toute modification dbt.
- Les colonnes exportées, déjà sur le jalon sélectionné.
- Deux écarts relevés avec l'export des indicateurs, antérieurs à ce travail et laissés en l'état :
  - l'export historique ne filtre pas les `chantier_territoire` non applicables ;
  - un `evolution_avancement` null fait planter l'export sur `.map`.

## Effet visible

Avec un filtre « en écart », « taux non calculé » ou « absence de taux départemental » coché, l'export historique contient les mêmes chantiers que le compteur de l'accueil et que l'export des indicateurs.

## Tests

Nouveau fichier `src/server/chantiers/__tests__/usecases/ExportCsvDesHistoriquesIndicateursUseCase.integration.test.ts`. Il instancie le use case avec un vrai `PrismaIndicateurRepository`. Pour chaque alerte (écart, taux non calculé, absence de taux départemental), il crée deux chantiers :

- l'un est en alerte sur le jalon par défaut seulement ;
- l'autre est en alerte sur le mandat et sur le jalon sélectionné seulement.

Le test vérifie que l'export ne garde que le premier.

## Laissé au builder

- La forme exacte des selects Prisma et du mapping, calquée sur `recupererPourExports`.
- La mise à jour du port `IndicateurRepository` et des éventuels doubles de test.
