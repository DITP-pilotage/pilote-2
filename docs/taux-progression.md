# Valeurs d'avancement et taux de progression de KPilote

Référence sur le calcul des valeurs, des objectifs et des taux de progression de KPilote : les règles en vigueur, où elles vivent dans le code, et ce qu'il faut vérifier quand on en change une.

Ce document se tient à jour : toute modification d'une règle décrite ici le met à jour dans la même PR (voir « Quand on modifie »). En cas de désaccord avec le code, on le signale au lieu de choisir en silence.

## Ce que KPilote calcule

KPilote suit des indicateurs dans le temps, sur des individus organisés en hiérarchie (France, régions, départements) et, pour certains indicateurs, détaillés selon des axes d'analyse (opérateur, tranche d'âge). Trois questions reviennent à chaque écran et à chaque outil de l'assistant :

- quelle est la valeur d'un indicateur pour un individu, à une date ;
- quelle cible vise-t-il ;
- quelle part du chemin a-t-il parcourue.

Les agents ne saisissent qu'à leur propre niveau. Tout le reste est reconstruit : la valeur d'une région à partir de ses départements, l'ensemble d'un axe à partir de ses modalités quand l'axe a une méthode de calcul, le taux à partir de la valeur et de la cible, le taux d'une collection à partir de ceux de ses indicateurs.

## Vocabulaire

| Terme | Sens |
| --- | --- |
| Indicateur | Une mesure suivie dans le temps. Porte une unité, un sens souhaité (`HAUSSE` ou `BAISSE`) et dit s'il attend une cible. |
| Référentiel | Une liste d'individus du même type (départements, régions). Un indicateur déclare ses référentiels par `IndicateurReferentiel`, qui porte une fonction d'agrégation. |
| Individu | Un élément d'un référentiel. On ne parle ni de territoire ni de maille. |
| Relation | Lien parent / enfant entre deux individus. Forme la hiérarchie. |
| Axe, modalité | Un axe d'analyse et ses valeurs possibles, rangées en niveaux. Un indicateur déclare ses axes dans un ordre, chacun avec une fonction : `SUM`, `AVG`, ou `NONE` (aucun niveau ne se calcule). |
| Combinaison | Un jeu de modalités, au plus une par axe ; un axe absent vaut « Tous ». La combinaison vide désigne un indicateur sans axe, ou « Tous » sur chaque axe. |
| Cellule | Un couple (individu, combinaison) d'un indicateur : l'unité de saisie. |
| Saisie | Une valeur d'avancement enregistrée : (indicateur, individu, combinaison, date) et sa valeur. |
| Objectif | Une valeur cible à une date cible, pour un indicateur et un individu. Un objectif ne porte pas de modalité. |
| Cible attendue | Paramètre de l'indicateur : dit si l'absence de cible est un manque ou un état normal. |
| Bucket | Une période du découpage demandé (`dateTrunc` : jour, semaine, mois, trimestre, année), désignée par son premier jour. |
| Série | La suite des points d'un individu sur une sélection, un point par bucket. |
| Valeur initiale | Le premier point de la série d'un individu. Point de départ du taux à la baisse. |
| Individu lu | L'individu sur lequel une lecture par lot lit un indicateur. |

## Règles

### Valeurs

**1. La saisie est la seule donnée stockée.** Les valeurs agrégées, les taux et les taux de collection ne sont jamais enregistrés : ils sont calculés à chaque lecture. Il n'y a ni table dérivée, ni cache à invalider. Ajouter, corriger ou supprimer une saisie change tous les résultats à la lecture suivante. Une valeur et une valeur cible sont des décimaux à deux décimales.

**2. Un individu est saisi ou agrégé, selon l'indicateur.** Un individu est agrégé s'il a au moins un enfant direct et que son référentiel est lié à l'indicateur avec une fonction d'agrégation autre que `NONE` (`getFonctionAgregation`). Sinon il est saisi. Ce n'est pas une propriété de l'individu : le même département peut être saisi pour un indicateur et sans objet pour un autre.

**3. La série d'un individu agrégé ignore ses propres saisies.** Si une région a des saisies alors que l'indicateur agrège les régions, elles ne sont pas lues : la série exposée est toujours la série calculée. Il n'y a qu'une source de vérité par individu et par indicateur. La saisie sur un individu agrégé n'est pas bloquée à l'écriture.

**4. L'agrégation se fait niveau par niveau.** La valeur d'un parent combine les valeurs de ses enfants directs, eux-mêmes saisis ou agrégés. On ne descend jamais à plat sur tous les descendants : une moyenne de moyennes n'est pas la moyenne des feuilles. Les fonctions sont `SUM` et `AVG` (moyenne simple, non pondérée).

**5. Une série est découpée en buckets, un point par bucket.** Le découpage est demandé par la lecture, le mois par défaut pour les valeurs. Quand plusieurs saisies tombent dans le même bucket, la plus récente compte (date, puis identifiant). La troncature est faite par PostgreSQL (`getValeursTronqueesForIndividus.sql`), le calcul reçoit des séries déjà propres.

**6. Les valeurs agrégées se reportent de façon permissive.** À chaque bucket où au moins un enfant a une valeur, le parent a un point : il combine la dernière valeur connue de chaque enfant à cette date. Un enfant sans valeur connue est noté manquant, et le point expose sa couverture (enfants avec valeur sur enfants au total). On affiche l'information au plus tôt, quitte à ce qu'elle soit partielle et que cela se voie.

**7. Les axes se combinent avant la hiérarchie des individus.** Pour un individu et une sélection de modalités, le graphe de calcul (`buildGrapheCalcul`, `sourceOf`) applique la première règle qui convient :

1. l'individu est agrégé : ses enfants sont la même sélection chez chacun de ses individus enfants, combinés par la fonction du référentiel ;
2. sinon, si un axe calculé (`SUM`, `AVG`) n'est pas sur une feuille, la cellule se calcule à partir du niveau du dessous de cet axe (« Tous » à partir des classes d'âge, « Jeunes » à partir de ses tranches), en ne prenant que les modalités qui ont des saisies pour cet individu, combinées par la fonction de l'axe. Avec deux axes à calculer, on descend d'abord le dernier déclaré : le calcul combine donc en premier les modalités du premier axe déclaré ;
3. sinon, plus aucun axe n'est à calculer : on lit la valeur saisie sur la cellule. Sur un axe sans calcul (`NONE`), on arrive ici à n'importe quel niveau, « Tous » compris ; sur un axe calculé (`SUM`, `AVG`), seulement sur une feuille, ses autres niveaux passant par le point 2 (règle 7 bis).

Sans sélection, la série d'un individu est « Tous » sur chaque axe.

**7 bis. Une valeur se saisit à tout niveau d'un axe ; la méthode de calcul de l'axe décide si elle est lue.** On ne présuppose pas la règle qui donnerait un niveau agrégé (PIL-2152) : une saisie peut porter sur une modalité feuille ou parente, ou sur « Tous » (l'axe absent de la combinaison), en saisie manuelle comme en import. Sur un axe calculé (`SUM`, `AVG`), la saisie d'un niveau agrégé est gardée mais pas lue : la valeur calculée s'affiche, comme pour un individu agrégé (règle 3). Sur un axe sans calcul (`NONE`), chaque niveau se lit tel qu'il est saisi : rien ne le recalcule, rien ne vérifie la cohérence entre niveaux, et un niveau sans saisie reste vide même si ses enfants en ont. L'observation suit la même règle : sur un axe sans calcul, une saisie ne fait attendre que sa propre sélection (une saisie de « 10-15 ans » ne fait pas attendre « Jeunes »). La saisie qui n'est pas lue n'est pas chargée dans le graphe (`isCombinaisonLue`) : elle ne compte ni dans les sélections observées ni dans la couverture.

L'import d'un fichier n'écrit que des niveaux qui seront lus (PIL-2155). Sur un axe sans calcul, une cellule du fichier peut nommer une feuille, une modalité parente ou « Tous », écrit « Tous », « Total » ou « Ensemble » (casse et accents libres) ; le nom d'une vraie modalité l'emporte sur ces alias. Une colonne de l'axe absente du fichier met toutes ses valeurs sur « Tous ». Une cellule vide n'est jamais « Tous » : elle reste à corriger, dans la grille. Sur un axe calculé, l'import refuse une modalité parente ou « Tous » (motif `NIVEAU_CALCULE`) et exige une colonne pour l'axe : une telle valeur serait gardée mais pas lue.

**8. Le calcul est une fonction pure, le chargement suit le calcul.** `computeSerieCellule` ne touche pas à la base : il reçoit un graphe et des saisies. `loadSeriesByIndividu` charge par lots, une fratrie à la fois, calcule le parent, puis oublie ce qui n'est pas demandé. Une lecture de plusieurs sélections pour un même individu (`loadSeriesBySelection`) les résout ensemble : chaque fratrie n'est chargée qu'une fois, et une cellule que plusieurs sélections partagent ne se calcule qu'une fois. Pour chaque individu, seules les sélections observées passent par le moteur : celles sous lesquelles tombe une combinaison saisie de l'individu ou d'un de ses descendants. Les autres n'ont aucun point et restent vides sans calcul. Sous un individu déjà calculé, le graphe ne reconstruit rien : sa série est relue telle quelle. La hiérarchie se parcourt en mémoire, sans requête récursive. Les lots d'une résolution (`planResolution`) ne dépendent que de la hiérarchie et des fonctions d'agrégation, pas des saisies : on les connaît avant toute lecture. Une lecture groupée de plusieurs indicateurs (`loadLastPointsByIndicateur`) en profite : elle déroule les lots de tous ses indicateurs ensemble et lit une fratrie en une seule requête pour tous ceux qui en sont au même point. Chaque indicateur garde son propre calcul ; seul le chargement est mis en commun, et le résultat est celui de sa lecture seule.

**9. Les filtres de dates s'appliquent en sortie.** `dateDebut` et `dateFin` ne restreignent pas le chargement : un point reporte une valeur qui peut être antérieure à la fenêtre. Ils filtrent les points calculés.

**10. Une lecture limitée ne charge que les points qu'elle demande.** Les lectures par lot ne demandent que les N derniers points (`lastPointCount`) : les N derniers points d'un parent ne dépendent que des N derniers de ses enfants, donc la requête ne charge que les N dernières saisies de chaque cellule. Le premier point d'une série se charge à part, par `loadFirstPoints` : le premier point d'un parent ne dépend que du premier point de ses enfants, donc une seconde requête ne charge que la première saisie de chaque cellule. Les deux lectures passent par le même moteur et se lancent en parallèle. Entre le premier point et les derniers, des reports manquent : une lecture limitée ne rend jamais les points du milieu.

### Objectifs

**11. Un objectif se saisit par individu, et s'agrège de façon stricte.** La règle saisi / agrégé est celle des valeurs (règle 2), et les objectifs saisis sur un individu agrégé sont ignorés. Mais un objectif agrégé n'existe à un bucket que si tous les enfants ont un objectif connu à cette date. Un objectif partiel n'a pas de sens : mieux vaut ne pas en afficher. Le découpage par défaut de la lecture des objectifs est l'année.

**12. L'objectif applicable à une valeur est le premier dont la date cible est au moins la date de la valeur.** S'il n'y en a pas, c'est le dernier objectif. La comparaison se fait sur les buckets, avec une égalité acceptée : une valeur de juin et un objectif fixé au 30 juin tombent sur le même bucket et vont ensemble. Avec un `>` strict, toute valeur du bucket de l'échéance sauterait à l'objectif suivant.

Avec quatre objectifs :

| Objectif | valeurCible | dateCible |
| --- | --- | --- |
| 1 | 10 | 2024-01-01 |
| 2 | 50 | 2025-01-01 |
| 3 | 60 | 2025-06-01 |
| 4 | 100 | 2026-02-01 |

| Bucket D de la valeur | Objectif applicable |
| --- | --- |
| D ≤ 2024-01-01 | 1 (cible 10) |
| 2024-01-01 < D ≤ 2025-01-01 | 2 (cible 50) |
| 2025-01-01 < D ≤ 2025-06-01 | 3 (cible 60) |
| 2025-06-01 < D ≤ 2026-02-01 | 4 (cible 100) |
| D > 2026-02-01 | 4 (cible 100), le dernier |

Les valeurs et les objectifs ont chacun leur découpage (`dateTruncValeur`, `dateTruncObjectif`, le mois par défaut pour la série de taux). Celui des objectifs doit être au moins aussi large que celui des valeurs : un objectif qui change plus souvent que les mesures ne peut pas être évalué. Le cas typique est une valeur au mois rapportée à un objectif à l'année.

**13. Un indicateur dit s'il attend une cible.** Le paramètre `cibleAttendue` vaut pour tous ses individus. Il ne change aucun calcul : il dit seulement comment lire l'absence de cible. Sans cible pour l'individu, l'écran affiche « Non renseignée » si une cible est attendue, « Non attendue » sinon. Une cible saisie s'affiche toujours, même sur un indicateur qui n'en attend pas, et une cible égale à 0 est une cible renseignée. Le paramètre vaut oui par défaut, à la création comme pour les indicateurs existants : hypothèse posée dans PIL-2004, à confirmer par le produit.

### Taux de progression d'un indicateur

**14. Un taux se calcule pour chaque point de la série qui a un objectif applicable.** Sans objectif pour l'individu, il n'y a pas de point de taux. Sans valeur, non plus. Un point de taux porte toujours sa valeur, sa cible et la date de celle-ci, même quand le taux lui-même ne se calcule pas (`tauxProgression: null`).

**15. La lecture du dernier taux rend la cible d'un individu qui n'a pas de valeur.** La série de taux reste vide, mais `GET /taux-progression/indicateurs` renvoie quand même l'individu, avec sa cible et `tauxProgression: null` : une cible saisie existe avant la première valeur, et un écran doit pouvoir la montrer. Faute de valeur, l'objectif applicable se choisit par rapport à la date du jour (à Paris), avec la règle 12 : le premier dont l'échéance n'est pas passée, sinon le dernier. Un individu sans valeur ni objectif reste omis.

**16. Pour un indicateur à axes, le taux se lit sur « Tous ».** L'objectif porte sur l'individu, sans modalité : on lui rapporte la série d'ensemble de l'individu. Il n'y a pas de taux par modalité. Sur un axe sans calcul, c'est la valeur saisie sur « Tous » (règle 7 bis).

**17. À la hausse, le taux rapporte la valeur à la cible.** `min(100, valeur / valeurCible × 100)`. Pas de taux si la cible vaut 0. Le taux est plafonné à 100 mais n'a pas de plancher : la règle suppose une valeur et une cible positives (voir les limites).

**18. À la baisse, le taux mesure le chemin parcouru depuis la valeur initiale.** `(valeur − valeurInitiale) / (valeurCible − valeurInitiale) × 100`, ramené à 0 s'il est négatif et à 100 s'il dépasse 100. Avec une première valeur de 100, une valeur de 60 et une cible de 0, le taux est de 40 %. Pas de taux si la cible est supérieure ou égale à la valeur initiale : il n'y a aucun chemin à parcourir. La règle se lit point par point, avec la cible applicable à chaque point.

**19. La valeur initiale est le premier point de la série de l'individu.** Elle est lue au découpage des valeurs et suit la date des saisies, pas leur ordre d'enregistrement. Pour un individu agrégé, c'est le premier point de sa série agrégée, même si un seul enfant est renseigné à cette date (règle 6). Elle ne dépend pas des filtres de dates. Elle n'est chargée que pour un indicateur à la baisse (`loadValeursInitiales`), et chaque point de taux la renvoie avec sa date (`valeurInitiale`, `dateValeurInitiale`, à `null` à la hausse).

**20. Un taux est tronqué à deux décimales, jamais arrondi.** On n'affiche pas 100 % tant que la cible n'est pas atteinte : 99,995 % reste 99,99 %.

### Taux de progression d'une collection

**21. Le taux d'une collection est la moyenne pondérée du dernier taux de ses indicateurs.** Chaque indicateur contribue avec le taux de son point le plus récent pour l'individu, pondéré par `collection_indicateur.ponderation` (1 par défaut). Le résultat est tronqué à deux décimales et plafonné à 100.

**22. Règle tout-ou-rien.** Si un indicateur pondéré n'a pas de taux, la collection n'en a pas. Un indicateur à pondération 0 est écarté du calcul et ne bloque rien. Le sens souhaité ne change rien à cette règle : un indicateur à la baisse compte comme les autres.

**23. Une collection sans taux dit pourquoi.** `raisonSansTaux` vaut `COLLECTION_VIDE`, `AUCUN_INDICATEUR_PONDERE` ou `INDICATEUR_NON_CALCULABLE`. La liste des contributions est toujours renvoyée, pour que le client désigne les indicateurs bloquants.

### Lectures

**24. Une lecture par lot lit chaque indicateur sur son individu lu.** Sans sélection, c'est l'individu racine de l'indicateur. Avec une sélection, c'est le premier individu sélectionné dont le référentiel est lié à l'indicateur. On ne remonte pas vers un ancêtre : un indicateur qu'aucun individu sélectionné ne concerne est absent de la réponse (`resolveIndividusCibles`).

**25. Variation, médiane et valeurs remarquables se lisent sur les derniers points.** La variation compare les deux derniers points d'un individu et vaut `null` s'il en a moins de deux. La médiane, le minimum et le maximum portent sur la dernière valeur de chaque individu d'un référentiel. La médiane est calculée en décimal exact.

**26. La lecture favorable ou défavorable est une règle partagée.** Une différence (variation, écart à la médiane) ou un extrême se lit selon le sens souhaité par `interpretDifference` et `interpretExtremes` (`kpilote-shared/interpretation.ts`). L'API, la webapp et l'assistant lisent la même règle, sur le nombre tel qu'il est affiché.

**27. L'API expose des primitives, pas des choix d'écran.** Elle renvoie les valeurs, les cibles, les taux, la valeur initiale, la cible attendue, la couverture et les raisons d'absence. La mise en forme (barre, libellé, masquage d'un bloc) se décide dans la webapp.

## Où vivent les règles

| Règle | Fichier (sous `apps/kpilote-api/src`, sauf mention) |
| --- | --- |
| Hiérarchie des individus, saisi ou agrégé | `indicateur/individuHierarchy.ts` (`getFonctionAgregation`) |
| Fonctions `SUM` et `AVG` | `indicateur/resolveAgregation.ts` |
| Graphe de calcul, règles des axes | `valeurAvancement/grapheCalcul.ts` |
| Cellule saisissable (tout niveau d'un axe) | `axe/rules.ts` (`checkCelluleSaisissable`) |
| Niveaux d'un axe qu'un import peut écrire, « Tous » et ses alias dans un fichier | `packages/kpilote-shared/src/valeurImport/niveauxAxe.ts` |
| Positions d'un axe, combinaisons, saisie lue ou ignorée, combinaisons qu'une saisie alimente | `axe/cube.ts` (`isCombinaisonLue`, `isFedBy`, `listCombinaisonsFedBy`) |
| Saisies d'un individu, cellules observées | `valeurAvancement/indexSaisies.ts` |
| Série d'une cellule, report permissif, couverture | `valeurAvancement/serieCellule.ts` |
| Lectures d'une série : entière, derniers points, premier point, plusieurs sélections | `valeurAvancement/loadSeries.ts` |
| Lots d'une résolution, calcul d'un lot | `valeurAvancement/planResolution.ts`, `valeurAvancement/runResolutionStep.ts` (état partagé : `resolution.ts`) |
| Sélections observées d'un individu | `valeurAvancement/observedSelections.ts` |
| Derniers points de plusieurs indicateurs en une lecture groupée | `valeurAvancement/loadLastPointsByIndicateur.ts` ; objectifs : `resolveObjectifsByIndicateur` (`objectifIndicateurIndividu/loadResolveObjectifContext.ts`) |
| Saisies tronquées par bucket | `prisma/sql/getValeursTronqueesForIndividus.sql` et `getPremieresValeursTronqueesForIndividus.sql` (sous `apps/kpilote-api`) |
| Objectifs agrégés, report strict | `objectifIndicateurIndividu/resolveObjectifIndividu.ts` |
| Cible attendue | champ `cibleAttendue` de l'indicateur (`prisma/schema.prisma`, sous `apps/kpilote-api`) ; affichage dans `apps/kpilote-webapp/src/components/indicateurs/IndicateurCible.tsx` |
| Objectif applicable, taux à la hausse et à la baisse | `valeurAvancement/resolveTauxProgression.ts` |
| Assemblage valeurs, objectifs et taux, dernier taux et cible sans valeur | `valeurAvancement/computeTauxProgressionPoints.ts` |
| Bucket d'une date, date du jour à Paris | `packages/kpilote-shared/src/dates.ts` |
| Taux d'une collection | `collection/resolveCollectionTauxProgression.ts` |
| Individu lu | `valeurAvancement/resolveIndividusCibles.ts` |
| Variation, médiane | `valeurAvancement/computeVariation.ts`, `computeMediane.ts`, `computeEcartMediane.ts` |
| Lecture selon le sens souhaité | `packages/kpilote-shared/src/interpretation.ts` |
| Contrats des réponses | `packages/kpilote-shared/src/valeurAvancement.ts`, `tauxProgression.ts`, `collectionTauxProgression.ts`, `indicateur.ts` |

## Lectures de l'API

| Route | Ce qu'elle renvoie | Query |
| --- | --- | --- |
| `GET /indicateurs/{id}` | L'indicateur, dont son sens souhaité et sa cible attendue | `getIndicateurByPublicId` |
| `GET /indicateurs/{id}/valeurs` | La série d'individus, saisie ou agrégée, avec contributions et couverture | `listValeursForIndicateur` |
| `GET /indicateurs/{id}/valeurs-par-combinaison` | Les séries d'un individu sur toutes les combinaisons de modalités (« Tous », parentes et feuilles), sans contributions. Derrière la feature `TABLEAU_VALEURS` | `listValeursByCombinaison` |
| `GET /indicateurs/{id}/valeurs-par-individu` | Les séries de plusieurs individus sur une même combinaison de modalités, sans contributions. Derrière la feature `TABLEAU_VALEURS` | `listValeursByIndividu` |
| `GET /indicateurs/{id}/objectifs` | Les objectifs d'individus, saisis ou agrégés | `listObjectifsForIndicateur` |
| `GET /indicateurs/{id}/taux-progression` | Un point de taux par bucket de valeur | `listTauxProgressionForIndicateur` |
| `GET /indicateurs/{id}/synthese-individus` | Dernière valeur, variation et écart à la médiane par individu | `listSyntheseIndividus` |
| `GET /indicateurs/{id}/valeurs-remarquables` | Minimum, médiane, maximum et dernières valeurs par référentiel | `listValeursRemarquablesForIndicateur` |
| `GET /dernieres-valeurs` | Par lot : dernière valeur et valeur précédente de chaque indicateur | `listDernieresValeurs` |
| `GET /taux-progression/indicateurs` | Par lot : dernier taux de chaque indicateur, ou sa cible seule sans valeur | `listDerniersTauxProgression` |
| `GET /taux-progression/collections` | Par lot : taux de chaque collection | `listCollectionTauxProgression` |
| `GET /collections/{id}/taux-progression` | Taux d'une collection et contributions de ses indicateurs | `getCollectionTauxProgression` |
| `GET /compteurs-indicateurs` | Indicateurs lisibles du périmètre comptés par situation, sur leur individu lu : dernier indice de confiance, évolution défavorable (dernière valeur contre la précédente, écart lu tel qu'il s'affiche), cible attendue manquante (aucun objectif sur l'individu lu), et nombre d'indicateurs du périmètre, lisibles ou non (`scopeTotal`) | `countIndicateurSituations` |
| `GET /indicateurs?confiances=…&alertes=…` | La liste restreinte aux indicateurs lisibles dont la situation est retenue | `listIndicateurs` |

Les outils de l'assistant (`assistant/tools/getSyntheseIndicateur.ts`, `getEvolutionIndicateur.ts`, `getSyntheseCollection.ts`) appellent les mêmes fonctions de calcul. Ils n'ont pas de règle propre.

### La série de taux pas à pas

`GET /indicateurs/{id}/taux-progression` prend 1 à N `individus`, `dateDebut` et `dateFin` (inclusifs, sur le bucket de chaque point), `dateTruncValeur` et `dateTruncObjectif` (le mois par défaut, voir la règle 12). Le taux d'une collection fixe les deux découpages au mois.

`computeTauxProgressionPoints`, partagé par la série de taux, le dernier taux et le taux des collections, sépare le chargement du calcul :

1. Il charge en parallèle les séries des individus (`loadSeriesByIndividu`, fratrie par fratrie), les objectifs (`loadResolveObjectifContext`, en un lot) et, pour un indicateur à la baisse, les valeurs initiales (`loadValeursInitiales`, décidé par `needsValeurInitiale`).
2. Pour chaque individu, il lit sa série (`serieOf`) et ses objectifs, saisis ou agrégés (`resolveObjectifIndividu`), triés par date cible.
3. `resolveTauxProgression`, pur, prend chaque point de la série : il écarte l'individu sans objectif, cherche l'objectif applicable (règle 12) et calcule le taux (règles 17 et 18). Il ne sait pas si une valeur ou un objectif est saisi ou agrégé.
4. La query filtre ensuite les points par `dateDebut` et `dateFin` (règle 9), puis les trie par individu, puis par date.

Chaque point renvoie sa valeur, la cible et la date cible de l'objectif applicable (de quoi tracer la ligne de cible et voir quand l'objectif change), son taux, et la valeur initiale avec sa date. Les cas limites :

| Situation | Résultat |
| --- | --- |
| Individu sans objectif | Absent de la réponse |
| Individu avec un objectif et aucune valeur | Absent de la série ; présent dans le dernier taux avec sa cible (règle 15) |
| À la hausse, `valeurCible = 0` | `tauxProgression: null` |
| À la hausse, valeur au-delà de la cible | 100 |
| À la baisse, `valeurCible ≥ valeurInitiale` | `tauxProgression: null` |
| À la baisse, valeur au-dessus de la valeur initiale | 0 |
| À la baisse, valeur sous la cible | 100 |

Les séries de valeurs agrégées (report permissif) et les objectifs agrégés (report strict) se déroulent pas à pas, avec des exemples, dans `indicateur-derives.md` et `objectifs-derives.md` (voir « Documents détaillés »).

## Pourquoi ce modèle

- Aucune désynchronisation possible entre les saisies et ce qui est affiché.
- Une région ou la France se lit par la même route et la même forme de réponse qu'un département.
- Les règles métier se testent sans base : ce sont des fonctions pures.
- Un client peut expliquer un résultat : contributions, couverture, valeur initiale, raison d'absence.

## Limites connues

- Chaque lecture recalcule. Le coût croît avec la profondeur de la hiérarchie et la longueur de l'historique. La profondeur visée est France, régions, départements ; rien n'empêche une demande plus large (communes), elle sera lente.
- À la baisse, une lecture par lot charge la valeur initiale par un second passage, en parallèle du premier. Sur les 120 individus d'un indicateur du jeu de démonstration : 0,5 à 1 ms de plus sans axe, 0,3 à 9 ms de plus avec axes, soit au plus 20 %. Une lecture de la série entière ne paie rien : elle porte déjà son premier point.
- La valeur initiale d'un individu agrégé peut être partielle. Tant que d'autres enfants entrent dans une somme après la première date, la valeur agrégée peut dépasser sa référence, et le taux à la baisse reste à 0 %.
- Changer le découpage des valeurs peut changer la valeur initiale, donc le taux à la baisse : au trimestre, la référence est la dernière saisie du premier trimestre.
- Un individu qui n'a qu'une valeur a un taux à la baisse de 0 %.
- À la hausse, une valeur ou une cible négative donne un taux faux, et l'API les accepte. Une valeur de −5 pour une cible de 100 donne −5 %. Avec une cible négative, le taux se lit à l'envers : −20 pour une cible de −10 donne 100 % alors que la cible n'est pas atteinte, −5 donne 50 % alors qu'elle est dépassée. Connu, non traité : à arbitrer avec le produit (plancher à 0, pas de taux pour une cible négative, ou rien).
- La série de taux (`GET /indicateurs/{id}/taux-progression`) et le taux d'une collection ne connaissent pas une cible saisie sans valeur : seule la lecture du dernier taux la rend (règle 15). Le graphique de la fiche n'affiche donc pas de ligne de cible pour un individu sans valeur, et le widget « indicateur » de l'assistant non plus.
- La cible d'un individu sans valeur dépend de la date du jour : elle change d'elle-même quand une échéance passe.
- La cible attendue alimente le compteur « cibles à renseigner » du tableau de bord (`CIBLE_MANQUANTE`) : un indicateur qui attend une cible et dont l'individu lu n'a aucun objectif, saisi ou agrégé. Un objectif échu ou égal à 0 vaut cible renseignée, comme sur la carte.
- Les cycles dans `Relation` ne sont pas détectés.
- Les objectifs ne se détaillent pas par modalité, et il n'y a pas de taux par modalité.
- Un axe a une seule fonction pour tous ses niveaux : on ne peut pas calculer « Jeunes » à partir de ses tranches et saisir « Tous ». Il faut choisir pour l'axe entier.
- Changer la fonction d'un axe (de `SUM` à `NONE` ou l'inverse) change les valeurs lues sans rien supprimer : les saisies des niveaux agrégés réapparaissent ou disparaissent.

## Quand on modifie

Une modification d'une règle de ce document touche en général plusieurs endroits. À vérifier dans la même PR :

1. **La règle et ses tests.** Une règle pure a son fichier de tests unitaires ; le chargement et les lectures ont des tests d'intégration au niveau de la query.
2. **Les lectures par lot.** Toute lecture qui limite le chargement (`lastPointCount`) doit encore recevoir les points dont la règle a besoin. Une règle qui lit un autre point que les N derniers ou le premier demande un nouveau chargement.
3. **Les contrats.** Schémas et descriptions de `kpilote-shared`, descriptions des routes.
4. **Les collections.** Leur taux dépend de celui des indicateurs.
5. **L'assistant.** Descriptions des outils, glossaire du prompt système, gabarits et formats des rapports, widgets du tableau de bord (`apps/kpilote-webapp/src/assistant/dashboard`). Il redit les règles en clair : il doit dire la même chose que le code.
6. **La webapp.** Les blocs qui affichent une valeur, une cible ou un taux (`components/indicateurs`, dont `IndicateurCible`, et `components/collections`). Le bloc « En un coup d'œil » du tableau de bord compte et filtre les indicateurs par situation (`indicateur/loadIndicateurSituations.ts`), qui consomme les deux derniers points et les objectifs de l'individu lu par des lectures groupées (`loadLastPointsByIndicateur`, `resolveObjectifsByIndicateur`), et le dernier niveau de confiance : la situation doit lire la même chose que la carte.
7. **Le back-office**, quand la règle dépend d'un paramètre de l'indicateur (sens souhaité, cible attendue).
8. **Le seed**, quand la recette doit montrer le nouveau cas.
9. **Ce document**, et le document détaillé concerné.

## Documents détaillés

Ils décrivent les algorithmes pas à pas, avec schémas. En cas de désaccord avec ce document, c'est celui-ci et le code qui font foi.

- `apps/kpilote-api/docs/architecture/indicateur-derives.md` : séries de valeurs agrégées, report permissif.
- `apps/kpilote-api/docs/architecture/objectifs-derives.md` : objectifs agrégés, report strict.
- `apps/kpilote-api/docs/architecture/collections-design.md` : collections.
- `apps/kpilote-api/docs/architecture/valeurs-derivees-design.md` : premier design des valeurs agrégées. Plusieurs de ses choix ont été remplacés : la coexistence d'une valeur saisie et d'une valeur calculée sur le même individu (ici règle 3), `SUM` comme seule fonction (règle 4), et la route `valeur-derivee` dédiée.
