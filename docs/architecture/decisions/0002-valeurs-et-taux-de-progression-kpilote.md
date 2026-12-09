# 2. Valeurs d'avancement et taux de progression de KPilote

Date : 2026-12-04

## Statut

Accepté. Décrit l'état du code après PIL-1777 (PR #2883, #2868 et #2869) et PIL-2139 (cible d'un individu sans valeur).

Ce document est la référence sur le calcul des valeurs, des objectifs et des taux de progression de KPilote. Toute modification d'une règle décrite ici met ce document à jour dans la même PR (voir « Quand on modifie »).

## Contexte

KPilote suit des indicateurs dans le temps, sur des individus organisés en hiérarchie (France, régions, départements) et, pour certains indicateurs, détaillés selon des axes d'analyse (opérateur, tranche d'âge). Trois questions reviennent à chaque écran et à chaque outil de l'assistant :

- quelle est la valeur d'un indicateur pour un individu, à une date ;
- quelle cible vise-t-il ;
- quelle part du chemin a-t-il parcourue.

Les agents ne saisissent qu'à leur propre niveau. Tout le reste est reconstruit : la valeur d'une région à partir de ses départements, l'ensemble d'un axe à partir de ses modalités, le taux à partir de la valeur et de la cible, le taux d'une collection à partir de ceux de ses indicateurs.

Ces règles se sont construites en plusieurs chantiers (valeurs dérivées, séries, objectifs dérivés, axes, sens souhaité, taux à la baisse) et sont décrites dans plusieurs documents de design, dont certains datent d'avant des décisions qui les ont remplacées. Ce document rassemble les décisions en vigueur et dit où elles vivent dans le code.

## Vocabulaire

| Terme | Sens |
| --- | --- |
| Indicateur | Une mesure suivie dans le temps. Porte une unité et un sens souhaité (`HAUSSE` ou `BAISSE`). |
| Référentiel | Une liste d'individus du même type (départements, régions). Un indicateur déclare ses référentiels par `IndicateurReferentiel`, qui porte une fonction d'agrégation. |
| Individu | Un élément d'un référentiel. On ne parle ni de territoire ni de maille. |
| Relation | Lien parent / enfant entre deux individus. Forme la hiérarchie. |
| Axe, modalité | Un axe d'analyse et ses valeurs possibles, rangées en niveaux. Un indicateur déclare ses axes dans un ordre, chacun avec une fonction. |
| Combinaison | Un jeu de modalités, une par axe. La combinaison vide désigne un indicateur sans axe. |
| Cellule | Un couple (individu, combinaison) d'un indicateur : l'unité de saisie. |
| Saisie | Une valeur d'avancement enregistrée : (indicateur, individu, combinaison, date) et sa valeur. |
| Objectif | Une valeur cible à une date cible, pour un indicateur et un individu. Un objectif ne porte pas de modalité. |
| Bucket | Une période du découpage demandé (`dateTrunc` : jour, semaine, mois, trimestre, année), désignée par son premier jour. |
| Série | La suite des points d'un individu sur une sélection, un point par bucket. |
| Valeur initiale | Le premier point de la série d'un individu. Point de départ du taux à la baisse. |
| Individu lu | L'individu sur lequel une lecture par lot lit un indicateur. |

## Décisions

### Valeurs

**1. La saisie est la seule donnée stockée.** Les valeurs agrégées, les taux et les taux de collection ne sont jamais enregistrés : ils sont calculés à chaque lecture. Il n'y a ni table dérivée, ni cache à invalider. Ajouter, corriger ou supprimer une saisie change tous les résultats à la lecture suivante. Une valeur et une valeur cible sont des décimaux à deux décimales.

**2. Un individu est saisi ou agrégé, selon l'indicateur.** Un individu est agrégé s'il a au moins un enfant direct et que son référentiel est lié à l'indicateur avec une fonction d'agrégation autre que `NONE` (`getFonctionAgregationActive`). Sinon il est saisi. Ce n'est pas une propriété de l'individu : le même département peut être saisi pour un indicateur et sans objet pour un autre.

**3. La série d'un individu agrégé ignore ses propres saisies.** Si une région a des saisies alors que l'indicateur agrège les régions, elles ne sont pas lues : la série exposée est toujours la série calculée. Il n'y a qu'une source de vérité par individu et par indicateur. La saisie sur un individu agrégé n'est pas bloquée à l'écriture.

**4. L'agrégation se fait niveau par niveau.** La valeur d'un parent combine les valeurs de ses enfants directs, eux-mêmes saisis ou agrégés. On ne descend jamais à plat sur tous les descendants : une moyenne de moyennes n'est pas la moyenne des feuilles. Les fonctions sont `SUM` et `AVG` (moyenne simple, non pondérée).

**5. Une série est découpée en buckets, un point par bucket.** Le découpage est demandé par la lecture, le mois par défaut pour les valeurs. Quand plusieurs saisies tombent dans le même bucket, la plus récente compte (date, puis identifiant). La troncature est faite par PostgreSQL (`getValeursTronqueesForIndividus.sql`), le calcul reçoit des séries déjà propres.

**6. Les valeurs agrégées se reportent de façon permissive.** À chaque bucket où au moins un enfant a une valeur, le parent a un point : il combine la dernière valeur connue de chaque enfant à cette date. Un enfant sans valeur connue est noté manquant, et le point expose sa couverture (enfants avec valeur sur enfants au total). On affiche l'information au plus tôt, quitte à ce qu'elle soit partielle et que cela se voie.

**7. Les axes se combinent avant la hiérarchie des individus.** Pour un individu et une sélection de modalités, le graphe de calcul (`buildGrapheSerie`, `decideRule`) applique la première règle qui convient :

1. l'individu est agrégé : ses enfants sont la même sélection chez chacun de ses individus enfants, combinés par la fonction du référentiel ;
2. sinon, un axe reste à détailler (à « Tous » ou sur une modalité parente) : on le descend d'un niveau, en ne gardant que les sélections observées pour cet individu, combinées par la fonction de l'axe. Parmi plusieurs axes, on détaille le dernier déclaré ;
3. sinon, la sélection est complète : le nœud est saisi.

Sans sélection, la série d'un individu est « Tous » sur chaque axe.

**8. Le calcul est une fonction pure, le chargement suit le calcul.** `resolveSerieNoeud` ne touche pas à la base : il reçoit un graphe et des saisies. `loadResolveSerieContext` charge par lots, une fratrie à la fois, calcule le parent, puis oublie ce qui n'est pas demandé. La hiérarchie se parcourt en mémoire, sans requête récursive.

**9. Les filtres de dates s'appliquent en sortie.** `dateDebut` et `dateFin` ne restreignent pas le chargement : un point reporte une valeur qui peut être antérieure à la fenêtre. Ils filtrent les points calculés.

**10. Une lecture limitée ne charge que les points qu'elle demande.** Les lectures par lot ne demandent que les N derniers points (`lastPointCount`) : les N derniers points d'un parent ne dépendent que des N derniers de ses enfants, donc la requête ne charge que les N dernières saisies de chaque cellule. Le premier point d'une série se charge à part, par `loadFirstPoints` : le premier point d'un parent ne dépend que du premier point de ses enfants, donc une seconde requête ne charge que la première saisie de chaque cellule. Les deux lectures passent par le même moteur et se lancent en parallèle. Entre le premier point et les derniers, des reports manquent : une lecture limitée ne rend jamais les points du milieu.

### Objectifs

**11. Un objectif se saisit par individu, et s'agrège de façon stricte.** La règle saisi / agrégé est celle des valeurs (décision 2), et les objectifs saisis sur un individu agrégé sont ignorés. Mais un objectif agrégé n'existe à un bucket que si tous les enfants ont un objectif connu à cette date. Un objectif partiel n'a pas de sens : mieux vaut ne pas en afficher. Le découpage par défaut de la lecture des objectifs est l'année.

**12. L'objectif applicable à une valeur est le premier dont la date cible est au moins la date de la valeur.** S'il n'y en a pas, c'est le dernier objectif. La comparaison se fait sur les buckets, avec une égalité acceptée : une valeur de juin et un objectif fixé au 30 juin tombent sur le même bucket et vont ensemble.

### Taux de progression d'un indicateur

**13. Un taux se calcule pour chaque point de la série qui a un objectif applicable.** Sans objectif pour l'individu, il n'y a pas de point de taux. Sans valeur, non plus. Un point de taux porte toujours sa valeur, sa cible et la date de celle-ci, même quand le taux lui-même ne se calcule pas (`tauxProgression: null`).

**13 bis. La lecture du dernier taux rend la cible d'un individu qui n'a pas de valeur.** La série de taux reste vide, mais `GET /taux-progression/indicateurs` renvoie quand même l'individu, avec sa cible et `tauxProgression: null` : une cible saisie existe avant la première valeur, et un écran doit pouvoir la montrer. Faute de valeur, l'objectif applicable se choisit par rapport à la date du jour (à Paris), avec la règle de la décision 12 : le premier dont l'échéance n'est pas passée, sinon le dernier. Un individu sans valeur ni objectif reste omis.

**14. Pour un indicateur à axes, le taux se lit sur « Tous ».** L'objectif porte sur l'individu, sans modalité : on lui rapporte la série d'ensemble de l'individu. Il n'y a pas de taux par modalité.

**15. À la hausse, le taux rapporte la valeur à la cible.** `min(100, valeur / valeurCible × 100)`. Pas de taux si la cible vaut 0. Le taux est plafonné à 100 mais n'a pas de plancher : la règle suppose une valeur et une cible positives (voir les limites).

**16. À la baisse, le taux mesure le chemin parcouru depuis la valeur initiale.** `(valeur − valeurInitiale) / (valeurCible − valeurInitiale) × 100`, ramené à 0 s'il est négatif et à 100 s'il dépasse 100. Avec une première valeur de 100, une valeur de 60 et une cible de 0, le taux est de 40 %. Pas de taux si la cible est supérieure ou égale à la valeur initiale : il n'y a aucun chemin à parcourir. La règle se lit point par point, avec la cible applicable à chaque point.

**17. La valeur initiale est le premier point de la série de l'individu.** Elle est lue au découpage des valeurs et suit la date des saisies, pas leur ordre d'enregistrement. Pour un individu agrégé, c'est le premier point de sa série agrégée, même si un seul enfant est renseigné à cette date (décision 6). Elle ne dépend pas des filtres de dates. Elle n'est chargée que pour un indicateur à la baisse (`loadValeursInitiales`), et chaque point de taux la renvoie avec sa date (`valeurInitiale`, `dateValeurInitiale`, à `null` à la hausse).

**18. Un taux est tronqué à deux décimales, jamais arrondi.** On n'affiche pas 100 % tant que la cible n'est pas atteinte : 99,995 % reste 99,99 %.

### Taux de progression d'une collection

**19. Le taux d'une collection est la moyenne pondérée du dernier taux de ses indicateurs.** Chaque indicateur contribue avec le taux de son point le plus récent pour l'individu, pondéré par `collection_indicateur.ponderation` (1 par défaut). Le résultat est tronqué à deux décimales et plafonné à 100.

**20. Règle tout-ou-rien.** Si un indicateur pondéré n'a pas de taux, la collection n'en a pas. Un indicateur à pondération 0 est écarté du calcul et ne bloque rien. Le sens souhaité ne change rien à cette règle : un indicateur à la baisse compte comme les autres.

**21. Une collection sans taux dit pourquoi.** `raisonSansTaux` vaut `COLLECTION_VIDE`, `AUCUN_INDICATEUR_PONDERE` ou `INDICATEUR_NON_CALCULABLE`. La liste des contributions est toujours renvoyée, pour que le client désigne les indicateurs bloquants.

### Lectures

**22. Une lecture par lot lit chaque indicateur sur son individu lu.** Sans sélection, c'est l'individu racine de l'indicateur. Avec une sélection, c'est le premier individu sélectionné dont le référentiel est lié à l'indicateur. On ne remonte pas vers un ancêtre : un indicateur qu'aucun individu sélectionné ne concerne est absent de la réponse (`resolveIndividusCibles`).

**23. Variation, médiane et valeurs remarquables se lisent sur les derniers points.** La variation compare les deux derniers points d'un individu et vaut `null` s'il en a moins de deux. La médiane, le minimum et le maximum portent sur la dernière valeur de chaque individu d'un référentiel. La médiane est calculée en décimal exact.

**24. La lecture favorable ou défavorable est une règle partagée.** Une différence (variation, écart à la médiane) ou un extrême se lit selon le sens souhaité par `interpretDifference` et `interpretExtremes` (`kpilote-shared/interpretation.ts`). L'API, la webapp et l'assistant lisent la même règle, sur le nombre tel qu'il est affiché.

**25. L'API expose des primitives, pas des choix d'écran.** Elle renvoie les valeurs, les cibles, les taux, la valeur initiale, la couverture et les raisons d'absence. La mise en forme (barre, libellé, masquage d'un bloc) se décide dans la webapp.

## Où vivent les règles

| Règle | Fichier (sous `apps/kpilote-api/src`, sauf mention) |
| --- | --- |
| Saisi ou agrégé, fonctions `SUM` et `AVG` | `indicateur/resolveAgregation.ts` |
| Graphe de calcul, règles des axes | `valeurAvancement/buildGrapheSerie.ts` |
| Série d'un nœud, report permissif, couverture | `valeurAvancement/resolveSerieNoeud.ts` |
| Chargement par lots, derniers points et premier point d'une série | `valeurAvancement/loadResolveSerieContext.ts` |
| Saisies tronquées par bucket | `prisma/sql/getValeursTronqueesForIndividus.sql` et `getPremieresValeursTronqueesForIndividus.sql` (sous `apps/kpilote-api`) |
| Objectifs agrégés, report strict | `objectifIndicateurIndividu/resolveObjectifIndividu.ts` |
| Objectif applicable, taux à la hausse et à la baisse | `valeurAvancement/resolveTauxProgression.ts` |
| Assemblage valeurs, objectifs et taux, dernier taux et cible sans valeur | `valeurAvancement/computeTauxProgressionPoints.ts` |
| Taux d'une collection | `collection/resolveCollectionTauxProgression.ts` |
| Individu lu | `valeurAvancement/resolveIndividusCibles.ts` |
| Variation, médiane | `valeurAvancement/computeVariation.ts`, `computeMediane.ts`, `computeEcartMediane.ts` |
| Lecture selon le sens souhaité | `packages/kpilote-shared/src/interpretation.ts` |
| Contrats des réponses | `packages/kpilote-shared/src/valeurAvancement.ts`, `tauxProgression.ts`, `collectionTauxProgression.ts` |

## Lectures de l'API

| Route | Ce qu'elle renvoie | Query |
| --- | --- | --- |
| `GET /indicateurs/{id}/valeurs` | La série d'individus, saisie ou agrégée, avec contributions et couverture | `listValeursForIndicateur` |
| `GET /indicateurs/{id}/objectifs` | Les objectifs d'individus, saisis ou agrégés | `listObjectifsForIndicateur` |
| `GET /indicateurs/{id}/taux-progression` | Un point de taux par bucket de valeur | `listTauxProgressionForIndicateur` |
| `GET /indicateurs/{id}/synthese-individus` | Dernière valeur, variation et écart à la médiane par individu | `listSyntheseIndividus` |
| `GET /indicateurs/{id}/valeurs-remarquables` | Minimum, médiane, maximum et dernières valeurs par référentiel | `listValeursRemarquablesForIndicateur` |
| `GET /dernieres-valeurs` | Par lot : dernière valeur et valeur précédente de chaque indicateur | `listDernieresValeurs` |
| `GET /taux-progression/indicateurs` | Par lot : dernier taux de chaque indicateur | `listDerniersTauxProgression` |
| `GET /taux-progression/collections` | Par lot : taux de chaque collection | `listCollectionTauxProgression` |
| `GET /collections/{id}/taux-progression` | Taux d'une collection et contributions de ses indicateurs | `getCollectionTauxProgression` |

Les outils de l'assistant (`assistant/tools/getSyntheseIndicateur.ts`, `getEvolutionIndicateur.ts`, `getSyntheseCollection.ts`) appellent les mêmes fonctions de calcul. Ils n'ont pas de règle propre.

## Conséquences

**Ce que ces choix apportent.**

- Aucune désynchronisation possible entre les saisies et ce qui est affiché.
- Une région ou la France se lit par la même route et la même forme de réponse qu'un département.
- Les règles métier se testent sans base : ce sont des fonctions pures.
- Un client peut expliquer un résultat : contributions, couverture, valeur initiale, raison d'absence.

**Ce qu'ils coûtent, et les limites connues.**

- Chaque lecture recalcule. Le coût croît avec la profondeur de la hiérarchie et la longueur de l'historique. La profondeur visée est France, régions, départements ; rien n'empêche une demande plus large (communes), elle sera lente.
- À la baisse, une lecture par lot charge la valeur initiale par un second passage, en parallèle du premier. Sur les 120 individus d'un indicateur du jeu de démonstration : 0,5 à 1 ms de plus sans axe, 0,3 à 9 ms de plus avec axes, soit au plus 20 %. Une lecture de la série entière ne paie rien : elle porte déjà son premier point.
- La valeur initiale d'un individu agrégé peut être partielle. Tant que d'autres enfants entrent dans une somme après la première date, la valeur agrégée peut dépasser sa référence, et le taux à la baisse reste à 0 %.
- Changer le découpage des valeurs peut changer la valeur initiale, donc le taux à la baisse : au trimestre, la référence est la dernière saisie du premier trimestre.
- Un individu qui n'a qu'une valeur a un taux à la baisse de 0 %.
- À la hausse, une valeur ou une cible négative donne un taux faux, et l'API les accepte. Une valeur de −5 pour une cible de 100 donne −5 %. Avec une cible négative, le taux se lit à l'envers : −20 pour une cible de −10 donne 100 % alors que la cible n'est pas atteinte, −5 donne 50 % alors qu'elle est dépassée. Connu, non traité : à arbitrer avec le produit (plancher à 0, pas de taux pour une cible négative, ou rien).
- La série de taux (`GET /indicateurs/{id}/taux-progression`) et le taux d'une collection ne connaissent pas une cible saisie sans valeur : seule la lecture du dernier taux la rend (décision 13 bis).
- La cible d'un individu sans valeur dépend de la date du jour : elle change d'elle-même quand une échéance passe.
- Les cycles dans `Relation` ne sont pas détectés.
- Les objectifs ne se détaillent pas par modalité, et il n'y a pas de taux par modalité.

## Quand on modifie

Une modification d'une règle de ce document touche en général plusieurs endroits. À vérifier dans la même PR :

1. **La règle et ses tests.** Une règle pure a son fichier de tests unitaires ; le chargement et les lectures ont des tests d'intégration au niveau de la query.
2. **Les lectures par lot.** Toute lecture qui limite le chargement (`lastPointCount`) doit encore recevoir les points dont la règle a besoin. Une règle qui lit un autre point que les N derniers ou le premier demande un nouveau chargement.
3. **Les contrats.** Schémas et descriptions de `kpilote-shared`, descriptions des routes.
4. **Les collections.** Leur taux dépend de celui des indicateurs.
5. **L'assistant.** Descriptions des outils, glossaire du prompt système, gabarits et formats des rapports, widgets du tableau de bord (`apps/kpilote-webapp/src/assistant/dashboard`). Il redit les règles en clair : il doit dire la même chose que le code.
6. **La webapp.** Les blocs qui affichent une valeur, une cible ou un taux (`components/indicateurs`, `components/collections`).
7. **Le seed**, quand la recette doit montrer le nouveau cas.
8. **Ce document**, et le document détaillé concerné.

## Documents détaillés

Ils décrivent les algorithmes pas à pas, avec schémas. En cas de désaccord avec ce document, c'est celui-ci et le code qui font foi.

- `apps/kpilote-api/docs/architecture/indicateur-derives.md` : séries de valeurs agrégées, report permissif.
- `apps/kpilote-api/docs/architecture/objectifs-derives.md` : objectifs agrégés, report strict.
- `apps/kpilote-api/docs/architecture/taux-progression.md` : objectif applicable, taux à la hausse et à la baisse, chargement de la valeur initiale.
- `apps/kpilote-api/docs/architecture/collections-design.md` : collections.
- `apps/kpilote-api/docs/architecture/valeurs-derivees-design.md` : premier design des valeurs agrégées. Plusieurs de ses décisions ont été remplacées : la coexistence d'une valeur saisie et d'une valeur calculée sur le même individu (ici décision 3), `SUM` comme seule fonction (décision 4), et la route `valeur-derivee` dédiée.
