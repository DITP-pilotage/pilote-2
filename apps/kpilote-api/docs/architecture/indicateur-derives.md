# Séries de valeurs dérivées

Date : 2026-05-21
Statut : implémenté

## Contexte métier

### Le modèle

- **Indicateur** — une métrique suivie dans le temps (ex. *nombre d'arbres plantés*, *taux d'équipement fibre*).
- **Référentiel** — une dimension d'analyse : une liste d'entités du même type (ex. *Départements*, *Régions*, *Ministères*). Un indicateur déclare sur quels référentiels il se suit, via le lien `IndicateurReferentiel` qui porte aussi sa `fonctionAgregation` (`SUM` ou `NONE`).
- **Individu** — une entité d'un référentiel (ex. *Bouches-du-Rhône* dans le référentiel *Départements*).
- **Relation** — lien parent/enfant entre individus, souvent entre référentiels (ex. *PACA* → *Bouches-du-Rhône*). Forme une hiérarchie typique *France → Régions → Départements*.
- **Valeur d'avancement** — une saisie d'un agent : `(indicateur, individu, date) → valeur`. La donnée brute du système.

### Saisies vs valeurs dérivées

Toute valeur n'est pas saisie. Selon l'indicateur, les agents peuvent saisir à différentes mailles — départementale, régionale, etc. — et les niveaux supérieurs (typiquement France) doivent être **reconstruits** par agrégation des enfants.

Un individu est donc soit :

- **feuille** pour cet indicateur — ses valeurs sont les saisies directes,
- **agrégé** — ses valeurs sont calculées à partir de ses enfants directs, eux-mêmes feuilles ou agrégés (récursivement).

Le statut feuille/agrégé n'est pas une propriété intrinsèque de l'individu : il dépend de l'indicateur. La règle est unique : c'est la `fonctionAgregation` portée par le lien `IndicateurReferentiel` du référentiel de l'individu qui détermine son statut (cf. `getFonctionAgregationActive`, `indicateur/resolveAgregation.ts`). `NONE` → feuille ; `SUM` (ou autre fonction à venir) → agrégé. Pour un indicateur à axes, une feuille côté individus peut encore être dérivée sur ses modalités (voir plus bas).

### Enjeux

1. **Reconstruire sans dupliquer la donnée** — pas de table dénormalisée de valeurs agrégées. Les dérivées sont recalculées à la lecture à partir des saisies feuilles. Source unique de vérité, pas de désynchronisation possible.
2. **Affichage au plus tôt** — un dashboard région ne doit pas attendre que les 100 départements aient saisi pour afficher quelque chose. Dès qu'un enfant a une valeur, on émet un point — quitte à exposer une couverture partielle, visible explicitement dans la réponse.
3. **Évolution dans le temps, pas snapshot** — afficher la trajectoire d'un indicateur agrégé, pas seulement sa dernière valeur. Le calcul doit reconstruire toute la série, pas juste l'état courant.
4. **Cohérence API entre feuilles et agrégés** — du point de vue du client (webapp), lire la série d'un département ou de la France doit se faire de la même façon, avec le même endpoint et la même forme de réponse (au discriminant `type` près).

## Objet

Exposer, pour un indicateur donné, la **série temporelle** de valeurs d'un individu — qu'il soit feuille (saisies directes) ou agrégé (valeurs reconstruites par agrégation hiérarchique de ses descendants). Tout passe par le même endpoint `GET /indicateurs/:id/valeurs` : un seul appel pour lire l'évolution dans le temps, quel que soit le niveau de l'individu dans la hiérarchie.

`GET /indicateurs/:id/valeurs-par-combinaison` (`queries/listValeursByCombinaison.ts`, derrière la feature `TABLEAU_VALEURS`) lit en une passe les séries d'un individu sur toutes les combinaisons de modalités : « Tous », modalités parentes et feuilles, sur chaque axe. Il passe par le même moteur (`loadSeriesBySelection`) et rend les mêmes points que `/valeurs` avec les mêmes `modalites`, sans les contributions des points dérivés. Il refuse en 400 `TROP_DE_COMBINAISONS` un indicateur dont les axes donnent plus de `MAX_COMBINAISONS_PAR_LECTURE` combinaisons.

`GET /indicateurs/:id/valeurs-par-individu` (`queries/listValeursByIndividu.ts`, même feature) lit les séries de plusieurs individus sur une combinaison : les mêmes points que `/valeurs`, sans les contributions des points dérivés. Comparer des individus agrégés les répéterait sur chaque point, pour chaque enfant.

## Architecture en couches

```
HTTP route  ─►  use case          ─►  functional core      ◄──  TypedSQL
/valeurs        listValeurs…ts        computeSerieCellule       getValeursTronquees…sql
                (orchestration I/O)   (pur, mémoïsé)            (bulk, par bucket)
```

Trois responsabilités séparées :

- **Use case** (`queries/listValeursForIndicateur.ts`) — permissions et conversion des points. Le chargement (arbre, liens indicateur↔référentiel, saisies tronquées) passe par `loadSeries.ts`. Aucun calcul métier.
- **Functional core** (`grapheCalcul.ts` + `serieCellule.ts`) — algorithme pur, sans Prisma. `buildGrapheCalcul` construit le graphe des cellules (individu × modalités fixées) ; `computeSerieCellule` en calcule les séries. Mémoïsé par `noeud.key`.
- **TypedSQL** (`prisma/sql/getValeursTronqueesForIndividus.sql`) — charge les saisies pré-tronquées et pré-dédoublonnées d'une fratrie (les enfants directs d'un même parent), une requête par fratrie que le calcul atteint, limitée aux N dernières saisies par cellule quand la lecture ne demande que les derniers points (`loadSeries.ts`).

Le découpage isole le calcul (testable sans DB) du chargement (testable par tests d'intégration).

## Cycle de vie d'une requête

`buildSeries` (`listValeursForIndicateur.ts`) déroule trois phases :

1. **Résolution des cibles** — `loadIndividusByPublicId` traduit les `publicId` demandés en `id` internes + `referentielId`.
2. **Chargement et calcul, fratrie par fratrie** — `loadSeriesByIndividu` :
   - charge la hiérarchie (`loadSousArbre`, BFS itératif niveau par niveau sur la table `relation`) et les fonctions d'agrégation (`loadFonctionsAgregation`, map `referentielId → FonctionAgregation`) ;
   - descend sous un individu seulement si son référentiel agrège, charge les saisies d'une fratrie (les enfants directs d'un même parent) en une requête `$queryRawTyped`, déjà groupées par bucket, calcule le parent avec le moteur, puis oublie ce qui n'est pas une cible ;
   - ne passe par le moteur que les sélections observées de chaque individu (une combinaison saisie de l'individu ou d'un de ses descendants tombe dessous) et ne reconstruit pas le graphe sous un individu déjà calculé (`resolvedIndividuIds`) : une lecture de tout le cube (`loadSeriesBySelection`) demande des centaines de sélections, la plupart jamais saisies ;
   - rend `serieOf(individu)` pour lire la série de chaque cible.
3. **Conversion** — on filtre par `dateDebut`/`dateFin` en sortie, puis on convertit en `ValeurAvancementApiModel`.

La mémoire d'une requête est celle d'une fratrie et des séries gardées, pas celle de tout le sous-arbre.

Le chargement suit un plan (`planResolution`) : la liste des lots, chacun une fratrie (ou un paquet de cibles saisies), dans l'ordre du calcul. Ce plan ne dépend que de la hiérarchie et des fonctions d'agrégation ; `runResolutionStep` calcule un lot à partir de saisies déjà chargées. `loadSeriesByIndividu` lit les saisies de chaque lot puis le calcule.

`loadLastPointsByIndicateur` lit les derniers points de plusieurs indicateurs, chacun sur son individu lu (le bloc « En un coup d'œil » du tableau de bord) :
- la hiérarchie vient de l'appelant (`loadReadingsHierarchy`) : un sous-arbre par individu lu distinct et les fonctions d'agrégation de tous les indicateurs, chargés une fois et partagés avec la lecture des objectifs ; les axes se lisent en deux requêtes pour tous (`loadAxesByIndicateur`) ;
- les plans de tous les indicateurs déroulés ensemble : à chaque tour, les prochains lots se regroupent par requête (mêmes individus saisis, mêmes combinaisons visées), et chaque groupe est lu en une requête `getValeursTronqueesForIndividus` sur tous ses indicateurs ; les groupes d'un tour se lisent en parallèle (`withConcurrency`) ;
- des indicateurs de même hiérarchie et mêmes agrégations lisent leurs fratries aux mêmes tours, donc en une requête pour tous ; une fratrie que deux plans lisent à des tours différents (individus lus différents) se relit à chacun. Le résultat de chaque indicateur est celui de sa lecture seule (`loadLastPointsByIndicateur.test.ts`) ;
- un indicateur ne se lit qu'une fois par appel : le résultat est rangé par indicateur, une seconde lecture est refusée plutôt que perdue.

`resolveObjectifsByIndicateur` rend les objectifs résolus de chaque indicateur sur son individu lu, sur la même hiérarchie : une requête `getObjectifsTronquesForIndividus` par paquet d'au plus `MAX_INDICATEURS_PER_OBJECTIFS_QUERY` indicateurs lus sur un même individu, résolu aussitôt. Une requête rend tout le sous-arbre de chacun de ses indicateurs : le paquet borne la mémoire, et seuls les objectifs résolus de l'individu lu restent.

`loadIndicateurSituations` charge cette hiérarchie une fois pour ses alertes, et les évalue l'une après l'autre : chacune borne déjà ses lectures par `withConcurrency`.

## Calcul de la série

### Distinction feuille / agrégé

`getFonctionAgregation` (`indicateur/individuHierarchy.ts`) : un individu est agrégé pour cet indicateur s'il a **au moins un enfant direct** *et* que son référentiel est lié à l'indicateur avec une `fonctionAgregation ≠ NONE`. Sinon il est feuille — sa série, ce sont ses saisies. Pour un indicateur à axes, la série d'une feuille sur « Tous » ou sur une modalité parente est elle aussi dérivée quand l'axe a une méthode de calcul (`SUM`, `AVG`) : `buildGrapheCalcul` (`findAgregationAxe`) la calcule à partir des modalités enfants observées, avec la fonction de l'axe. Sur un axe sans calcul (`NONE`), chaque niveau, « Tous » compris, est saisi : sa série, ce sont ses saisies. L'import de fichier suit la même règle (`valeurImport/niveauxAxe.ts` dans `kpilote-shared`) : il propose tous les niveaux d'un axe sans calcul, et seulement les feuilles d'un axe calculé, pour ne jamais écrire une saisie qui ne serait pas lue.

Une valeur se saisit à tout niveau d'un axe (PIL-2152). Sur un axe calculé, la saisie d'un niveau agrégé est gardée mais pas lue : `findCombinaisonSaisie` (`valeurAvancement/indexSaisies.ts`) écarte les combinaisons que l'axe calcule (`isCombinaisonLue`), pour le graphe comme pour les sélections observées. Les combinaisons qu'une saisie alimente se lisent dans le modèle du cube (`axe/cube.ts`, `feeds`) : sur un axe calculé, sa position et tous les niveaux au-dessus ; sur un axe sans calcul, sa position seule, donc une saisie ne fait attendre que sa propre sélection sur cet axe.

Conséquence importante : si un individu intermédiaire (ex. région) a des saisies *mais* que l'indicateur est configuré avec `SUM` sur les régions, ses saisies sont **ignorées**. La série exposée est toujours la dérivée. Cela évite l'ambiguïté sémantique d'avoir deux sources de vérité, en attendant le blocage strict de la saisie côté commande.

### Cas feuille

Trivial : on prend la série déjà tronquée chargée depuis SQL et on emballe chaque ligne en `PointInterne` de type `saisie`. Le bucket vient du `date_trunc` Postgres, la `dateOrigine` est conservée pour debug.

### Cas agrégé : combineLatest permissif

Le cœur du système (`computeSerieDerivee`, `serieCellule.ts`). Pour chaque enfant direct, on récupère récursivement sa série (feuille ou dérivée). On fusionne ensuite ces séries niveau par niveau, en répondant à la question : « à chaque date où *au moins un enfant* a une valeur connue, quelle est la somme des dernières valeurs connues de tous les enfants ? »

Mécanique en deux passes :

1. **Union des buckets** — on collecte l'ensemble des dates distinctes apparaissant dans une série enfant, triées ASC. C'est le squelette temporel du parent.
2. **Sweep avec pointers (carry-forward)** — on parcourt les buckets en ordre croissant. Pour chaque enfant on maintient un pointer qui avance tant que la prochaine valeur de cet enfant a une date ≤ bucket courant. La valeur courante de l'enfant à ce bucket est donc *sa dernière valeur connue* — c'est le carry-forward.

À chaque bucket on émet un point avec :

- la somme des valeurs des enfants présents,
- les `contributions` détaillées par enfant (`source: 'saisie' | 'derivee' | 'manquante'`),
- la `couverture` (`{ nbEnfantsAvecValeur, nbEnfantsTotal }`) propre à ce point.

**Permissif** signifie : on n'attend pas que tous les enfants aient saisi pour commencer la série. Dès qu'un enfant a une valeur, on émet ; les autres apparaissent en `manquante`. La couverture progresse dans le temps à mesure que les saisies arrivent. Un dashboard affiche donc l'info au plus tôt, quitte à montrer une couverture partielle — visible explicitement dans la réponse.

### Mémoïsation

`computeSerieCellule` consulte un cache `Map<cellule.key, Point[]>` local à un lot. D'un lot à l'autre, les séries déjà résolues passent par `serieByIndividu` : un individu résolu n'est pas recalculé tant que sa série est gardée, et elle est oubliée dès qu'elle a servi si ce n'est pas une cible (un individu à deux parents, hors cibles, peut donc se calculer deux fois). Si `/valeurs?individus=FRANCE,REG-PACA` est appelé, la série de `REG-PACA` est calculée une seule fois — le calcul de FRANCE réutilise la série déjà résolue. La complexité d'un appel multi-cibles reste celle d'une seule passe sur l'arbre.

### Dédoublonnage par bucket (côté SQL)

Si un individu a plusieurs saisies dans le même bucket (ex. deux saisies en janvier avec `dateTrunc=month`), on conserve **la plus récente**. C'est fait au load via `DISTINCT ON (individu_id, combinaison_id, date_trunc(...)) ORDER BY ..., date DESC, id DESC` — l'algo voit déjà une série propre à un point par bucket.

### Complexité

Pour un sous-arbre avec `N` buckets distincts au total et `E` enfants par parent :

- Temps : `O(N × E)` par parent agrégé (la passe pointers est amortie). Avec mémoïsation, chaque sous-arbre n'est calculé qu'une fois.
- Mémoire : `O(N × E)` pour stocker les séries intermédiaires + cache.

Ordres de grandeur ciblés : France / 18 régions / ~100 départements, ~60 buckets en mensuel → ~1k entries pour la série France (~100 KB JSON). Le passage à `dateTrunc=day` sur la même hiérarchie monte à ~3 MB — borné mais à surveiller.

## Modèle de réponse

Discriminated union sur `type` pour chaque item :

```ts
type ValeurApiModel =
  | { type: 'saisie';  indicateur; individu; date; valeur }
  | { type: 'derivee'; indicateur; individu; date; valeur
      fonctionAgregation: 'SUM'
      contributions: Array<{ individu; valeur: number|null; date: string|null;
                             source: 'saisie' | 'derivee' | 'manquante' }>
      couverture: { nbEnfantsAvecValeur; nbEnfantsTotal } }
```

Pour un point `derivee`, `date` est la **date du bucket** (post-troncature). La date d'origine de chaque contribution (pré-troncature) reste accessible via `contributions[i].date`. On n'expose **pas** les contributions transitives — le client peut interroger l'enfant agrégé pour drill-down.

Query params côté entrée :

- `individus` — 1..100 publicIds
- `dateDebut` / `dateFin` — fenêtre inclusive, appliquée **après** calcul (pas de troncature de l'historique chargé : voir tradeoffs)
- `dateTrunc` — `day | week | month | quarter | year`, **défaut `month`**

## Choix techniques & tradeoffs

### Pas de CTE récursive Postgres

Le calcul reste en JS. La hiérarchie réelle est peu profonde (3-4 niveaux), le BFS itératif sur `relation` est lisible et débuggable. Le coût d'une CTE récursive ne serait justifié qu'à beaucoup plus grande échelle.

### Functional core pur

`computeSerieCellule` ne touche jamais Prisma. Toute la donnée nécessaire (cellules agrégées et leurs enfants, saisies, fonctions d'agrégation) est passée dans un `GrapheCalcul`. Tests purs rapides, le use case sert d'adaptateur I/O.

### Carry-forward sans coupe à l'entrée

On charge tout l'historique des saisies des descendants, sans pré-filtrer par `dateDebut`/`dateFin`. Le filtre s'applique en sortie sur les buckets calculés. Cela évite des points fantômes ou des approximations à la borne `dateDebut` (une valeur dont la dernière saisie connue est antérieure à la fenêtre serait sinon perdue). Coût mémoire borné par la volumétrie cible.

### `dateTrunc=month` par défaut

Le défaut limite l'explosion de points pour les indicateurs à saisie quotidienne. Pour les dates exactes, le client passe explicitement `dateTrunc=day`.

### Limite de volumétrie : département max

Profondeur supportée : France → Régions → Départements (~100 feuilles). Le code n'oppose aucun garde-fou à des demandes plus volumineuses (ex. communes, ~36k feuilles) : la requête sera juste lente. À reconsidérer si on observe un cas réel en prod.

### Permissif vs strict

On a choisi la sémantique permissive (émettre dès qu'un enfant a une valeur) plutôt que stricte (attendre la couverture complète). Côté produit : un dashboard doit afficher l'information disponible le plus tôt possible. La `couverture` exposée donne au client toute l'info pour signaler visuellement les zones partielles s'il le souhaite.

## Hors scope

- Blocage de la saisie sur indicateur avec `fonctionAgregation ≠ NONE` (côté commands `upsertValeurAvancement`)
- Autres fonctions d'agrégation (AVG, MIN, MAX, COUNT…) — l'enum reste `SUM | NONE`
- Détection de cycles dans `relation`
- Paramètre `?contributions=false` pour alléger la réponse
- Support communes
