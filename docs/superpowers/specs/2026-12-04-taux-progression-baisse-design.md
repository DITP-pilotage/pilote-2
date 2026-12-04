# Taux de progression d'un indicateur à la baisse : design

Date : 2026-12-04
Tickets : PIL-1777 (story), sous-tâches PIL-2090, PIL-2091 et PIL-2092. Epic PIL-1775.
Périmètre : `apps/kpilote-api`, `packages/kpilote-shared`, `apps/kpilote-webapp`
Branches : `feat/PIL-2090-taux-baisse` depuis `dev`, puis une branche par sous-tâche, empilées. Une PR par sous-tâche.

## Objectif

Depuis PIL-1778, un indicateur à la baisse n'a pas de taux de progression : `min(100, VA / VC × 100)` n'a de sens qu'à la hausse, et l'API renvoie `tauxProgression: null` en gardant la valeur et la cible.

Ce chantier calcule ce taux à partir d'une valeur initiale, la première valeur connue de l'individu :

```
taux = (VA observée − VA initiale) / (VC − VA initiale) × 100, borné entre 0 et 100
```

Avec une première valeur de 100, une valeur observée de 60 et une cible de 0, le taux est de 40 %.

## Hors périmètre

- Le calcul des indicateurs à la hausse, inchangé.
- Le contenu du centre d'aide : il sera refait plus tard (décidé le 2026-11-30).
- Une valeur initiale saisie à la main : la story demande de ne pas en saisir.
- Afficher la valeur initiale sur la fiche ou la carte : l'API la renvoie, aucun écran ne la montre dans ce chantier.

## Approches pour charger la valeur initiale

Les cartes d'indicateurs, les collections et l'assistant ne lisent que les derniers points de la série (`lastPointCount`). La valeur initiale est le premier.

1. **Dans la même requête SQL (retenue).** `getValeursTronqueesForIndividus` garde le premier bucket de chaque cellule en plus des N derniers. Un seul passage, et seulement pour les indicateurs à la baisse. Le premier point d'une série agrégée ne dépend que des premières saisies de ses enfants, comme ses N derniers points ne dépendent que de leurs N dernières saisies.
2. **Un second chargement dédié.** Plus isolé, mais la hiérarchie et les saisies sont lues deux fois par indicateur à la baisse.
3. **Tout l'historique pour les indicateurs à la baisse.** Le plus simple à écrire, mais c'est ce que `lastPointCount` évite sur l'accueil.

## Décisions

1. **Pour un individu agrégé, la valeur initiale est la première valeur de sa série, même partielle** (décidé le 2026-12-04). Le taux se lit sur la valeur d'ensemble de l'individu : dès qu'une valeur existe, un taux se calcule. Conséquence acceptée : tant que des enfants entrent dans une somme après la première date, la valeur agrégée peut dépasser sa référence et le taux reste à 0 %.
2. **La valeur initiale est le premier point de la série telle qu'elle est lue** (confirmé le 2026-12-04) : même découpage que les autres points (`dateTruncValeur`, le mois par défaut). Si le premier mois contient deux saisies, la plus récente du mois compte, comme partout ailleurs. Elle ne dépend pas des filtres `dateDebut` et `dateFin`, appliqués en sortie.
3. **Pas de taux si la cible est supérieure ou égale à la valeur initiale** : `tauxProgression` vaut `null`, la valeur et la cible restent renvoyées. La cible est celle de l'objectif applicable au point, donc la règle se lit point par point.
4. **Bornes et troncature** : 0 % si la valeur est au-dessus de la référence, 100 % si elle est sous la cible. Deux décimales, arrondi vers le bas, comme à la hausse : on n'affiche pas 100 % tant que la cible n'est pas atteinte.
5. **Chaque taux porte sa valeur initiale et la date de celle-ci** (confirmé le 2026-12-04) : `valeurInitiale` et `dateValeurInitiale`, à `null` pour un indicateur à la hausse. Un client peut ainsi expliquer le calcul ; l'assistant s'en sert dans PIL-2092.
6. **Rien n'est stocké.** Le taux est calculé à la lecture : ajouter, corriger ou supprimer la première valeur change la référence et les taux à la lecture suivante.
7. **La première valeur n'est chargée que pour un indicateur à la baisse.** Les lectures des indicateurs à la hausse gardent la même requête.

## Découpage

### PR 1 : PIL-2090, la règle et son chargement (API)

- **Règle pure**, `valeurAvancement/resolveTauxProgression.ts` : la formule à la baisse remplace le `null` systématique. `resolveTauxProgression` reçoit la valeur initiale de chaque individu ; chaque point porte `valeurInitiale` et `dateValeurInitiale`.
- **Chargement**, `prisma/sql/getValeursTronqueesForIndividus.sql` et `valeurAvancement/loadResolveSerieContext.ts` : option `withFirstPoint`. Le contexte expose `firstPointOf(individu)` à côté de `serieOf(individu)`. En interne, une série partielle garde son premier point et ses N derniers : un parent agrégé en a besoin pour son propre premier point.
- **Pipeline**, `valeurAvancement/computeTauxProgressionPoints.ts` : demande le premier point quand `sensSouhaite` vaut `BAISSE` et le transmet à la règle.
- **Lectures** : `listTauxProgressionForIndicateur` (courbe de la fiche) et `listDerniersTauxProgression` (cartes) renvoient les deux nouveaux champs. Les contributions des collections et la synthèse de l'assistant reçoivent le taux calculé, sans autre changement dans cette PR.
- **Schémas partagés** : `tauxProgressionPointApiModelSchema` et `dernierTauxProgressionApiModelSchema` gagnent `valeurInitiale` et `dateValeurInitiale` ; les descriptions de `tauxProgression` et des routes sont mises à jour.
- **Webapp** : aucun écran ne change. Le bloc « Cible » affiche le taux dès que l'API le renvoie. Seules les fabriques de données de test suivent le contrat.
- **Documentation** : `apps/kpilote-api/docs/architecture/taux-progression.md`, section « Indicateurs à la baisse ».

Entre cette PR et la suivante, une collection qui contient un indicateur à la baisse reste « non calculable », alors que la contribution de cet indicateur porte déjà un taux. De même, l'assistant reçoit un taux que la description de son outil dit toujours vide. Les trois PR sont fusionnées ensemble.

### PR 2 : PIL-2091, collections (API et webapp)

- `resolveCollectionTauxProgression` ne traite plus `BAISSE` à part : un indicateur à la baisse pondéré contribue avec son taux, et sans taux il est non calculable comme un autre.
- La raison `INDICATEUR_A_LA_BAISSE` disparaît de `raisonSansTauxSchema`, de `CollectionAvancement` et de `CollectionTauxProgression`.

### PR 3 : PIL-2092, assistant

- Descriptions de `get_synthese_indicateur` et `get_synthese_collection`, glossaire du prompt système, gabarits et formats des rapports, widgets du tableau de bord : plus de « sans objet (indicateur à la baisse) ».
- `get_synthese_indicateur` renvoie la valeur initiale et sa date pour que l'assistant explique le taux.
- Tant que l'article du centre d'aide ne décrit que le calcul à la hausse, l'assistant tient la règle à la baisse de son glossaire.

## Limites connues

- Changer le découpage (`dateTruncValeur`) peut changer la valeur initiale, donc le taux : au trimestre, la référence est la dernière saisie du premier trimestre.
- Un individu qui n'a qu'une valeur a un taux de 0 % : sa valeur observée est sa valeur initiale.

## Vérification

`pnpm -F @pilote/kpilote-api lint` et `test`, `pnpm -F @pilote/kpilote-shared lint`, `pnpm -F @pilote/kpilote-webapp lint` et `test`. Tests d'API en TDD : la règle pure dans un fichier de tests unitaires, le chargement et les lectures en intégration. Aucun test de composant.
