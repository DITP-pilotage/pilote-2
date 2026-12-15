# Bloc « En un coup d'œil » du tableau de bord : design

Date : 2026-12-11
Tickets : PIL-2005 (epic), PIL-2006, PIL-2007, PIL-2008
Périmètre : `apps/kpilote-api`, `packages/kpilote-shared`, `apps/kpilote-webapp`
Maquette de référence : Figma « KPILOTE - Refonte UX (Julien) », page « Prototype KPILOTE », écran « Mon tableau de bord » (node 1524:17321), amendée par la proposition validée le 2026-12-11 (voir « Bloc »).

## Objectif

En arrivant sur son tableau de bord, l'utilisateur voit d'un coup d'œil la situation de ses indicateurs et va directement à ceux qui demandent son attention. Un bloc placé au-dessus de « Mes indicateurs » donne trois lectures :

- la répartition des indices de confiance (PIL-2006) ;
- le nombre d'évolutions défavorables (PIL-2007) ;
- le nombre de cibles attendues non renseignées (PIL-2008).

Chaque compteur est un filtre de la liste « Mes indicateurs ». Les compteurs se recalculent selon le périmètre et les filtres actifs, comme les compteurs d'alerte de PILOTE PPG.

## Hors périmètre

- Le bouton « Analyse IA » de la maquette.
- La section « Indicateurs épinglés » : elle n'est ni comptée à part ni filtrée (voir décision 6).
- L'état « Pas d'indice de confiance attendu » que montrent certaines cartes de la maquette : aucun paramètre ne le porte aujourd'hui.
- Les collections (onglet « Mes collections »).

## Vocabulaire

- **Indicateur lisible** : indicateur de « Mes indicateurs » qui a un individu lu, au sens de `resolveIndividusCibles` (`docs/taux-progression.md`, règle 24). Sans sélection, c'est son individu racine ; avec une sélection, le premier individu sélectionné dont le référentiel lui est lié. Un indicateur non lisible est la carte grise « Données non disponibles » de la liste.
- **Situation d'un indicateur** : pour un indicateur lisible, sur son individu lu,
  - `confiance` : indice du dernier niveau de confiance publié, ou `NON_RENSEIGNE` ;
  - `evolutionDefavorable` : vrai si l'écart entre la dernière valeur et la précédente est `unfavorable` selon `interpretDifference` (kpilote-shared) et le sens souhaité. Faux si l'écart est nul, s'il n'y a pas de valeur précédente ou pas de valeur du tout ;
  - `cibleManquante` : vrai si l'indicateur a `cibleAttendue` à vrai et qu'aucune cible n'est disponible pour l'individu lu. Une cible égale à zéro est renseignée.

Chaque champ reprend exactement la lecture qu'affiche la carte : `listDerniersNiveauxConfiance`, `listDernieresValeurs` (deux derniers points) et `listDerniersTauxProgression` (cible, y compris pour un individu sans valeur depuis PIL-2139). La carte et le bloc ne peuvent pas diverger.

## Approches

1. **L'API calcule la situation de tout le périmètre (retenue).** Une fonction calcule la situation de chaque indicateur de « Mes indicateurs » en réutilisant les trois lectures par lot. Une route rend les compteurs ; `GET /indicateurs` accepte les filtres et les applique avec la même fonction. Le compteur et la liste filtrée ne peuvent pas diverger, et les filtres existent pour tout client de l'API. Coût : le calcul porte sur tout le périmètre à chaque changement de filtre ou de page, à mesurer (voir « Performance »).
2. **Tout calculer dans le navigateur.** Charger tous les indicateurs et leurs trois lectures, puis compter, filtrer et paginer côté client. Écartée : un gros périmètre se charge en entier à l'ouverture, et les filtres n'existeraient que dans la webapp alors que kpilote-api est une API à part entière.
3. **Stocker la situation en base et la recalculer à chaque saisie.** Écartée : une valeur saisie sur un enfant change la situation de tous ses ancêtres sur tous les axes ; trop de recalculs et de risques d'incohérence pour ce besoin.

## Décisions

1. **Un clic sur un compteur filtre la liste** (il ne la réordonne pas). Un second clic retire le filtre. Le périmètre sélectionné est conservé. (Décidé le 2026-12-11.)
2. **Combinaison des filtres**, reprise de l'epic :
   - plusieurs indices de confiance : l'un **ou** l'autre ;
   - plusieurs alertes (« évolution défavorable », « cible manquante ») : l'une **ou** l'autre ;
   - indices et alertes ensemble : les deux conditions (**et**).
3. **Recalcul croisé des compteurs** :
   - la répartition des indices tient compte des alertes sélectionnées, pas des indices sélectionnés (sinon tous les autres indices tomberaient à zéro dès le premier clic) ;
   - chaque compteur d'alerte tient compte des indices sélectionnés, pas des alertes sélectionnées.
4. **Seuls les indicateurs lisibles sont comptés.** Le surtitre du bloc annonce leur nombre : « En un coup d'œil · 21 indicateurs ». Un indicateur non lisible n'a pas d'indice « non renseigné », il n'est pas lisible.
   Sans sélection, un indicateur sans individu racine (aucun référentiel lié, ou référentiels vides) n'est pas lisible côté API, alors que la carte ne le grise pas (`resolveIndicateurReading` rend `isUnavailable: false` sans sélection) : elle s'affiche sans données. On ne touche pas la carte dans ce chantier. Le surtitre peut donc annoncer moins d'indicateurs que la liste sans filtre, ce qui est attendu : il ne compte que les lisibles. (Choix du builder.)
5. **Avec au moins un filtre actif, les indicateurs non lisibles sortent de la liste** : faute de lecture, ils ne remplissent aucun critère. La liste filtrée correspond exactement au compteur. Sans filtre, la liste reste celle d'aujourd'hui (non lisibles en fin, en gris).
6. **Les épinglés ne bougent pas.** Ils sont déjà dans « Mes indicateurs », donc comptés et filtrés à leur place dans la liste ; la section « Indicateurs épinglés » reste un raccourci, sans filtre.
7. **Les filtres vivent dans l'URL** du tableau de bord, comme `selectedIndividus` : un lien partagé ou un retour depuis une fiche rend le même état. Changer un filtre remet le curseur de pagination à zéro.

## Contrat d'API

### Situation (interne)

Une fonction de `apps/kpilote-api` prend les indicateurs d'un `where` (celui que `listIndicateurs` construit aujourd'hui : permissions, `acces`, `recherche`…) et la sélection d'individus, et rend la situation de chaque indicateur lisible. Elle appelle les trois lectures par lot sur l'ensemble du périmètre ; c'est la seule source des compteurs et des filtres.

### Compteurs

Nouvelle route `GET /compteurs-indicateurs` (le nom évite la collision avec `/indicateurs/{id}`).

Paramètres : ceux de `GET /indicateurs` qui définissent le périmètre (`acces`, `individus`, `recherche`, `rechercheIdentifiant`, `ids`), plus `confiances` et `alertes` (voir ci-dessous). Pas de pagination, pas d'`epingle`.

Réponse :

```ts
{
  total: number                       // indicateurs lisibles du périmètre, sans filtre
  scopeTotal: number                  // indicateurs du périmètre, lisibles ou non (phrase de synthèse)
  confiances: Record<IndiceConfiance | 'NON_RENSEIGNE', number>  // les cinq clés, zéro compris
  alertes: { EVOLUTION_DEFAVORABLE: number; CIBLE_MANQUANTE: number }
}
```

Les compteurs appliquent la décision 3. Le schéma de réponse est `situationCountsApiModelSchema` (`packages/kpilote-shared/src/situation.ts`).

### Filtres de la liste

`GET /indicateurs` accepte deux paramètres CSV optionnels :

- `confiances` : indices de confiance, plus `NON_RENSEIGNE` ;
- `alertes` : `EVOLUTION_DEFAVORABLE`, `CIBLE_MANQUANTE`.

Avec au moins un des deux, la liste ne garde que les indicateurs lisibles dont la situation remplit la décision 2 (concrètement : un `id in` ajouté au `where`, avant `paginateBySegments`). `total` compte alors les indicateurs filtrés. Sans eux, rien ne change.

La route des épinglés (`epingle: true`) ne reçoit jamais ces paramètres de la webapp.

## Bloc

Design validé le 2026-12-14, après plusieurs essais sur la page réelle (la première proposition, barre de répartition et pastilles, a été abandonnée). Écarts assumés avec Figma :

- **Indice de confiance** : une carte avec un anneau de répartition (`DonutChart`, kpilote-ui), total au centre, et à côté cinq étiquettes cliquables, du plus dégradé au plus serein (Objectifs compromis, Appuis nécessaires, Objectifs atteignables, Objectifs sécurisés, Non renseigné) : l'ordre de `CATEGORIES_CONFIANCE`. Chaque étiquette porte une pastille de couleur, le picto météo, le libellé et le nombre, sans pourcentage. Les teintes de l'anneau et des pastilles sont les aplats de la carte des niveaux de confiance (tokens `--color-confiance-*`, communs avec PIL-2098).
- **Alertes** : comme Figma, une carte par alerte sur la ligne de la confiance, sans carte « À surveiller » autour (retour du PO, 2026-12-14 ; la confiance prend environ 55 % de la largeur, chaque alerte 22 %). « N évolutions défavorables » et « N cibles à renseigner » (le libellé « actions à réaliser » de Figma est remplacé), l'icône à droite du nombre, puis les noms des premiers indicateurs concernés (10 au plus, par nom) sur six lignes au plus, suivis de « , … » quand l'alerte en compte davantage.
- **Compteur à zéro** : reste affiché, n'est plus cliquable, s'atténue. S'il est déjà actif, il reste cliquable pour pouvoir le retirer.
- **État actif** : l'étiquette garde son fond clair et prend un contour de sa couleur, pour que le picto reste lisible, sans coche ni gras qui changeraient sa largeur ; les autres étiquettes et les autres segments de l'anneau s'estompent, le segment choisi s'épaissit. La carte d'alerte garde son fond blanc et sa hauteur, prend un contour bleu, et une coche dans un rond bleu remplace son icône. Les boutons portent `aria-pressed`. L'anneau s'anime au clic et quand la répartition change, sauf si l'utilisateur a demandé à réduire les animations.
- **Pas de rappel des filtres** : étiquettes et tuiles montrent ce qui est actif, un second clic retire un filtre. « Tout effacer » reste à droite du titre du bloc, grisé et inactif sans filtre, pour que rien ne bouge au premier clic.
- **Phrase de synthèse** sous le bloc, comme Figma : « À l'agrégat de référence (ou : Sur le périmètre sélectionné), N indicateurs sont concernés par l'indice de confiance. Les M restants sont sans données. » N est le `total` des lisibles, M la différence avec `scopeTotal`, les indicateurs du périmètre lisibles ou non. La phrase de Figma sur les indicateurs pour qui aucun indice n'est attendu viendra avec un paramètre « indice de confiance attendu » sur l'indicateur, qui n'existe pas encore. Sans indicateur dans le périmètre (`scopeTotal` à 0), pas de phrase : la liste le dit déjà.
- **Titre de la liste** : « Mes indicateurs », avec « N indicateurs sur M » quand un filtre est actif. M est le `total` de la route des compteurs (indicateurs lisibles) : une liste filtrée ne contient que des lisibles (décision 5), le rapport compare donc des nombres de même nature. Pas de second appel à la liste.
- **Chargement** : la page n'attend pas les compteurs, qui lisent tout le périmètre et coûtent plus que la liste. Le bloc affiche un squelette de sa taille (comme les cartes), sans message de chargement ; une erreur de calcul ne fait tomber que le bloc. Un changement de filtre garde le bloc précédent jusqu'aux nouveaux compteurs (transition).
- Pas de bouton « Analyse IA ».

Le bloc vit dans `apps/kpilote-webapp` (composants métier), découpé selon `kpilote-react.md`. Les accords (« 1 évolution défavorable », « 3 évolutions défavorables ») passent par le helper de pluriel existant s'il y en a un.

## Découpage

Série de PR empilées, base `dev`.

1. **PIL-2006, sous-ticket API** : fonction de situation (confiance seulement, structure prête pour les deux alertes), route des compteurs avec `confiances`, filtre `confiances` sur `GET /indicateurs`, schémas dans kpilote-shared, tests.
2. **PIL-2006, sous-ticket webapp** : bloc avec la tuile de confiance, filtres dans l'URL, rappel des filtres, titre de liste.
3. **PIL-2007** (direct) : `evolutionDefavorable` dans la situation, alerte dans la route et le filtre, tuile « évolutions défavorables ».
4. **PIL-2008** (direct) : `cibleManquante`, alerte, tuile « cibles à renseigner ».

Les deux sous-tickets de PIL-2006 sont à créer dans Jira (sprint actif, Produit PMB).

## Performance

La situation se calcule sur tout le périmètre, à chaque requête de compteurs et à chaque page de liste filtrée. Avant d'ouvrir la PR 1, mesurer sur le jeu de démonstration du seed, avec l'utilisateur qui a le plus d'indicateurs attribués, puis à chaque PR qui ajoute une lecture (la PR 3 ajoute les deux derniers points, la PR 4 le taux). Seuil retenu : la route des compteurs et une page de liste filtrée répondent en moins de 500 ms en local ; les mesures vont dans la description de chaque PR. (Choix du builder : la page fait déjà ces trois lectures pour chaque carte, le bloc ne doit pas doubler le temps d'affichage.) Au-delà, corriger dans la série (PR empilée dédiée si besoin) : par exemple ne charger que la lecture dont les filtres et compteurs ont besoin, ou partager un chargement entre les lectures. Ne pas reporter.

## Documentation

- `docs/taux-progression.md` : ajouter la route des compteurs et le filtre de liste au tableau des routes, et la situation comme consommateur des lectures par lot dans « Quand on modifie ». Aucune règle de calcul ne change.
- Description OpenAPI de `GET /indicateurs` : documenter `confiances`, `alertes` et l'effet sur les non lisibles.

## Tests

- API (Vitest) : situation et compteurs sur des cas construits par fixtures — les critères d'acceptation des trois tickets (hausse 10 → 8 compté, baisse 8 → 10 compté, stable ou sans précédente exclu, cible à zéro exclue, sans cible attendue exclu, non renseigné compté), la combinaison des filtres (décision 2), le recalcul croisé (décision 3), les non lisibles exclus (décisions 4 et 5), et l'égalité compteur / `total` de la liste filtrée.
- Webapp : pas de test de composant. Logique pure éventuelle (lecture et écriture des filtres dans l'URL) testée si elle existe.
- `pnpm -F @pilote/kpilote-api lint` et `test`, idem pour `kpilote-shared` et `kpilote-webapp`. Recette visuelle par Jordan.

## Laissé au builder

- Noms de la route, des paramètres, des champs et des valeurs d'enum, dans les conventions.
- Découpage interne des composants du bloc.
- Forme exacte de la barre de répartition (composant kpilote-ui générique ou local).
- Événements Matomo des clics sur les compteurs, en suivant `analyticsEvents.dashboard`.
