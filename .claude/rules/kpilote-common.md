---
paths:
  - "apps/kpilote-*/**"
  - "packages/kpilote-*/**"
---

# kpilote : règles communes

Valent pour `kpilote-api`, `kpilote-webapp`, `kpilote-admin`, `kpilote-shared` et `kpilote-ui`. On applique ces règles au code qu'on écrit ou qu'on touche dans la PR ; on ne refactore pas l'existant hors périmètre sans demande explicite.

## Nommage

### Technique en anglais, termes métier en français
Fonctions, types, variables, paramètres, champs internes et noms de fichiers : verbes et mots techniques en anglais (`get`, `list`, `load`, `build`, `resolve`, `find`, `upsert`, `By`, `For`, `key`, `context`, `error`). Les termes du domaine restent en français : axe, modalité, combinaison, cellule, individu, indicateur, référentiel, saisie, valeur, collection, commentaire, objectif, niveau de confiance, brouillon, justification.
Pourquoi : le code se lit comme du TypeScript standard, et le vocabulaire métier reste celui de la spec.
- À faire : `loadModalitesContext`, `findOrCreateCombinaisons`, `idByKey`, `enfantsByParent`, `existingIds`
- À éviter : `chargerContexteModalites`, `trouverOuCreerCombinaisons`, `idParCle`, `existantes`

### Un mot français ne nomme qu'un objet du domaine
Un mot reste en français s'il désigne une chose que l'utilisateur manipule et que la spec nomme (un commentaire, un niveau de confiance, un brouillon). Tout le reste est en anglais : les verbes (`open`, `close`, `edit`, `submit`, `save`), les capacités et les états (`can`, `is`, `has`, `missing`, `blocked`, `pending`), et les objets d'interface (`modal`, `thread`, `hint`, `view`, `point`, `axis`, `panel`). En cas de doute, on se demande si le mot survivrait à un changement d'écran : « commentaire » oui, « modale » non.
Pourquoi : un verbe ou un adjectif français ne porte aucun sens métier ; il oblige seulement à lire deux langues dans le même nom.
- À faire : `useCanEditCommentaire`, `openNiveauConfiance`, `publishBlockerOf`, `MedianeView`, `MedianeViewPoint`
- À éviter : `usePeutModifierCommentaire`, `ouvrirNiveau`, `publicationManqueOf`, `RegletteComparaison`, `PointSurAxe`, `useEcritures`
- Un mot lu dans un ticket ou sur une maquette n'est pas pour autant du domaine : « réglette », « encart », « fil » décrivent un affichage. Le titre d'un bloc ou d'une section non plus (« En un coup d'œil », « Mes indicateurs », « répartition ») : le composant prend un nom anglais (`SituationOverview`, `ConfianceDistribution`).
- Un adjectif accolé à un objet du domaine reste un état, donc en anglais : « dernière valeur » s'écrit `lastValeur`, « évolution défavorable » `unfavorableEvolution`, « cible manquante » `missingCible`. Une valeur de contrat que la spec nomme (`EVOLUTION_DEFAVORABLE`, `CIBLE_MANQUANTE`) garde son nom ; les identifiants techniques qui en dérivent passent en anglais (`hasUnfavorableEvolution`, `hasMissingCible`).
- Le code existant en français n'est pas un modèle. On ne le recopie pas, on ne s'aligne pas sur lui, et on le renomme dans une PR dédiée plutôt qu'au fil d'une autre.

### Pas d'accent dans les identifiants
Les identifiants s'écrivent sans accent : `modalite`, `referentiel`, `Visibilite.PRIVE`.
Pourquoi : c'est la pratique constante de kpilote (aucun identifiant accentué hors un script), contrairement à pilote-ppg.

### Vocabulaire kpilote, pas celui de pilote-ppg
On parle d'**individu** (un territoire n'est qu'un cas d'individu) et de **référentiel** ; jamais de « maille » ni de « territoire » dans le code, l'UI ou les docs.
Pourquoi : kpilote est une marque blanche ; ces termes portent un sens précis dans pilote-ppg.
- À faire : `buildGrapheIndividus`, « individus enfants »
- À éviter : `buildGrapheTerritoire`, `maille`

### Pas de nom à une ou deux lettres
Sauf index de boucle et paramètres de comparateur triviaux, on écrit le nom complet.
Pourquoi : un nom court oblige à remonter au contexte pour savoir ce qu'il désigne.
- À faire : `.map((modalite) => modalite.publicId)`, `catch (error)`
- À éviter : `.map((m) => m.publicId)`, `catch (e)`

## Fonctions

### Paramètres sous forme d'objet nommé
Une fonction qui prend deux paramètres ou plus reçoit un objet déstructuré. Un paramètre unique peut rester positionnel (`useCanWriteDataIndicateur(indicateurId)`).
Pourquoi : le site d'appel dit ce qu'il passe, on ajoute un paramètre sans casser l'ordre, on ne confond pas deux `string`.
- À faire : `getAxeByPublicId({ publicId })`, `prefetchSelectedData({ queryClient, indicateurId, selected })`
- À éviter : `prefetchSelectedData(queryClient, indicateurId, selected)`

### Fonctions fléchées exportées, exports nommés
Hors composants React : `export const foo = (...): T => ...`. Jamais d'`export default` (lint `import/no-default-export`), jamais de barrel `index.ts`.
Pourquoi : forme constante de l'API et de shared (324 contre 0) ; un import nommé se renomme et se cherche sans ambiguïté.

## Code générique

### Un helper générique vit dans un module partagé, pas dans le fichier qui l'utilise
Un helper qui ne parle pas du domaine du fichier où on l'écrit (texte, nombres, dates, collections, flux, lecture de fichier, hook, filtre d'UI) va dans le module transverse du projet. Avant de l'écrire, on cherche s'il existe déjà : dans es-toolkit, puis dans ces modules.
- `packages/kpilote-shared` : logique pure utile à plusieurs projets (`texte.ts`, `nombre.ts`, `dates.ts`, `record.ts`). Un formateur `Intl` partagé entre l'API et un front vit dans `nombre.ts` (ou `dates.ts`) ; le fichier de domaine qui en dérive une lecture l'importe.
- `packages/kpilote-ui` : composants et helpers d'interface (`commandFilter`, `PickerList`).
- `apps/kpilote-api` : `src/framework/` (`collections/`, `concurrency.ts`, `llm/`). Un ajout y reste soumis à « Pas de framework sans discussion ».
- `apps/kpilote-webapp` et `apps/kpilote-admin` : `src/lib/` (logique pure, hooks), et `src/api/` pour un client transverse (`api/sse.ts`).

Pourquoi : un helper rangé dans un fichier métier ne se trouve pas, et on le réécrit ailleurs. Avant PIL-1995, `commandFilter` existait en trois copies, `emptyToNull` en trois variantes et le `pad` des dates ISO en deux.
- À éviter : `components/import-valeurs/pluralize.ts`, `duplicatesOf` privé dans `valeurImport/rules.ts`, une liste cmdk recopiée de `Picker`.
- Exception : un helper de deux lignes sur es-toolkit, à un seul usage, peut rester local (`sortCandidats` dans `components/import-valeurs/grille.ts`).
- Du code qu'on extrait ou qu'on déplace se trie de nouveau, morceau par morceau : un helper privé d'un composant (`toPercent`) ne suit pas ce composant dans son nouveau fichier métier, il va dans le module transverse.

## Lisibilité

### Pas de ternaire imbriqué
Un ternaire ne contient pas d'autre ternaire. Au-delà d'un niveau, on écrit une fonction nommée avec des retours anticipés (ou un `switch`). Règle oxlint `no-nested-ternary`.
Pourquoi : un ternaire imbriqué se lit à rebours et cache les cas.
- À faire :
  ```ts
  const signOf = (ecart: number): string => {
    if (ecart < 0) return MINUS
    if (ecart > 0) return '+'
    return ''
  }
  ```
- À éviter : `const sign = ecart < 0 ? MINUS : ecart > 0 ? '+' : ''` (`kpilote-api/src/assistant/tools/rapport/format.ts`)
- En JSX, une suite de cas exclusifs (chargement, vide, liste) devient un composant local à retours anticipés, pas une série de `{a && !b ? ... : null}` qui répètent les négations (`ContenuCorbeille` dans `kpilote-admin/src/routes/_authed/centre-aide/index.tsx`).

### Pas de `&&` et `||` mélangés dans une même expression
On nomme chaque sous-condition par un booléen au nom métier, ou on écrit des retours anticipés.
Pourquoi : la précédence se devine mal, même parenthésée ; le nom dit l'intention.
- À faire :
  ```ts
  const hasChildren = enfants.length > 0
  const isAddingChild = ajout?.parent === modalite.id
  const showChildren = hasChildren || isAddingChild
  ```
- À éviter : `{(enfants.length > 0 || ajout?.parent === modalite.id) && (...)}` (`kpilote-admin/src/components/ModalitesArbre.tsx`), `if (!output || (pending && !isStreaming)) return null` (`kpilote-webapp/src/assistant/AssistantMessage.tsx`)

### Une condition qui encode une convention se nomme
Quand un test ne dit pas ce qu'il signifie et qu'il faut connaître une convention du domaine pour le lire (un `undefined` qui vaut la marginale d'un axe, un `null` qui vaut « pas encore créé », une fonction qui vaut « axe sans calcul »), on l'extrait dans une fonction ou un booléen au nom métier, et le commentaire au-dessus dit la convention. Si la même condition revient ailleurs, on réutilise ce nom. Un test qui n'est qu'une garde de typage, sans cas réel derrière, le dit en commentaire.
Pourquoi : `modaliteId === undefined` ne dit pas « marginale » ; sans le nom, le lecteur prend un cas métier pour une garde de typage, ou l'inverse, et chaque copie de la condition peut dériver de l'autre.
- À faire :
  ```ts
  // Un axe absent d'une combinaison ou d'une sélection désigne sa marginale
  // (« Tous » à l'écran) : il n'y a pas de modalité.
  export const isMarginale = (modaliteId: string | undefined): modaliteId is undefined =>
    modaliteId === undefined

  if (isMarginale(selectedModalite)) return true
  ```
- À éviter : `if (selectedModalite === undefined) return true` au milieu d'une règle, sans dire que l'axe absent désigne sa marginale.

### Transformations de collection avec es-toolkit
Pour indexer, regrouper, dédoublonner, partitionner, compter, sommer ou chercher un extremum, on appelle la fonction nommée d'`es-toolkit` (`keyBy`, `groupBy`, `uniqBy`, `partition`, `countBy`, `sortBy`, `sumBy`, `maxBy`) au lieu de l'écrire à la main. Elles renvoient un `Record` : avec `noUncheckedIndexedAccess`, `byId[id]` est déjà typé `T | undefined`, on l'utilise tel quel. Quand une signature attend une `Map`, `toMap(record)` de `@pilote/kpilote-shared/record`, plutôt que `new Map(Object.entries(...))` au milieu d'un algo.
Pourquoi : le nom dit l'intention ; une boucle `get(k) ?? []` puis `push` se relit à chaque fois.
- À faire : `const modalitesByNiveau = groupBy(modalites, (modalite) => modalite.niveauId)`, `const individuById = keyBy(individus, (individu) => individu.id)`
- À éviter :
  ```ts
  const modalitesByNiveau = new Map<string, Modalite[]>()
  for (const modalite of modalites) {
    const list = modalitesByNiveau.get(modalite.niveauId) ?? []
    list.push(modalite)
    modalitesByNiveau.set(modalite.niveauId, list)
  }
  ```

### Lire une valeur inconnue avec zod, pas avec `instanceof` ni `typeof`
Pour vérifier la forme d'une valeur `unknown` (une erreur attrapée, un message de conversation, une entrée de `localStorage`, un paramètre d'URL), on décrit ce qu'on attend par un schéma zod et on le lit par `safeParse`, plutôt que par `instanceof Error` ou une garde écrite à la main (`typeof x === 'object' && x !== null && 'id' in x && typeof x.id === 'string'`).
Pourquoi : le schéma dit d'un bloc la forme attendue et donne le type ; on teste ce qu'on lit vraiment (un `message` de type `string`) et non une classe, et une garde à la main grossit vite en chaîne de `&&`.
- À faire :
  ```ts
  const errorWithMessageSchema = z.object({ message: z.string() })

  const reasonOf = (error: unknown): string =>
    errorWithMessageSchema.safeParse(error).data?.message ?? 'unknown'
  ```
- À éviter : `reason: error instanceof Error ? error.message : 'unknown'`, `typeof search.article === 'string' ? search.article : undefined` dans un `validateSearch` (on passe un schéma zod à `validateSearch`)
- `instanceof` reste de mise pour discriminer une classe d'erreur (`AppError`, `HTTPError`, `Prisma.PrismaClientKnownRequestError`, `ZodError`) et pour les types DOM ou natifs (`HTMLElement`, `Date`, `Temporal.PlainDate`).
- `typeof` reste de mise pour restreindre une union déjà typée (`Date | string`, `string | number | null`, `ReactNode`) et pour aiguiller une conversion selon le type d'une cellule (`toCelluleSource`).

### Pas d'IIFE
Pas de `(async () => { ... })()` ni de `(() => ...)()` en JSX : on extrait une fonction nommée.
Pourquoi : une IIFE est une fonction anonyme déguisée en expression ; son nom manque à la lecture et au test.

### Pas de valeur magique : une énumération typée, sinon une constante nommée
Un ensemble fermé de valeurs (états, sens, catégories) devient une constante `as const` et le type qui en dérive, dans `kpilote-shared` dès que l'API ou un autre front s'en sert. Les dérivés (libellé affiché, icône, couleur) se lisent dans un `Record<Type, …>` indexé par cette énumération. Une valeur isolée qui porte un sens (plafond, délai, clé de cache) devient une constante nommée.
Pourquoi : le compilateur signale une faute de frappe ou un cas oublié, la fiche et la carte restent synchronisées, et le nom dit à quoi sert la valeur. Un libellé d'UI ne sert jamais de valeur de comparaison.
- À faire : `DIRECTIONS_VARIATION` et `directionOfDifference` (`kpilote-shared/interpretation.ts`), puis `LABEL_BY_DIRECTION: Record<DirectionVariation, string>` côté webapp ; `SENS_SOUHAITES` et ses libellés (`kpilote-shared/indicateur.ts`) ; `maxBatchSize: MAX_INDICATEURS_PAR_REQUETE`.
- À éviter : `direction: 'EN HAUSSE' | 'EN BAISSE' | 'STABLE'` comparé à la main dans deux composants, `if (label === 'Objectifs compromis')`, `maxBatchSize: 100` sans nom.
- Un littéral reste acceptable quand il est déjà typé par une union (`tone="success"`, `statut: 'PUBLIE'` vérifié par Prisma) : le compilateur le contrôle.

## Textes de l'UI

### Pas de tiret cadratin « — » dans les textes affichés
Ni dans les phrases, ni comme séparateur de titre, ni comme valeur vide. On reformule (deux phrases, deux-points, parenthèses). Une valeur absente s'affiche par un tiret simple `-`.
Pourquoi : demande d'Antoine ; c'est une marque de texte généré.
- À faire : `'Le fichier est illisible. Vérifiez son format.'`, `valeur ?? '-'`
- À éviter : `'Le fichier est illisible — vérifiez son format.'`, `valeur ?? '—'`

### Textes en français, ponctuation française
Messages affichés et messages d'erreur en français, points de suspension « … » (pas `...`), guillemets « ».

## Commentaires

### Commentaires en français, sur le pourquoi
Un commentaire explique une contrainte, un invariant ou un choix (verrou, cascade, renvoi à un doc de `docs/architecture/`), pas ce que le code dit déjà.
Pourquoi : pratique constante de l'API ; les bons noms remplacent les commentaires descriptifs.
- À faire : `// Supprimer une modalité qui précise des valeurs les rendrait orphelines.` (`deleteModalite.ts`)

## Tests

### Un `describe` porte le nom de ce qu'il teste
Le titre d'un `describe` est l'identifiant de ce qu'on teste, tel qu'on le chercherait dans le code : la fonction (`describe('depthFirst', …)`), la query ou la command (`describe.concurrent('listValeursByCombinaison', …)`), la route (`'GET /indicateurs/{id}/valeurs'`). Un cas se précise après un tiret (`'buildGrapheSerie — deux axes'`), et deux fonctions testées ensemble se nomment toutes les deux (`'buildSeriesByCombinaison et listPeriodes'`). Le comportement attendu se dit dans le titre du `it`, en français.
Pourquoi : on retrouve les tests d'une fonction en cherchant son nom, et le rapport d'un test en échec dit quelle fonction casse. Un mot qui décrit un thème ne dit ni l'un ni l'autre.
- À faire : `describe('depthFirst', …)`, `describe('withRows et withColumns', …)`
- À éviter : `describe('parcours', …)`, `describe('layout', …)`, `describe('lectures des individus', …)`

## Formatage et lint

### Prettier sur les fichiers modifiés uniquement
`pnpm exec prettier --write <fichiers modifiés>`, jamais sur un dossier entier ; relire `git status` avant de committer.
Pourquoi : un formatage de dossier gonfle le diff de fichiers hors sujet.

### Le lint fait foi
`pnpm -F <package> lint` doit passer (oxlint type-aware, `tsc`, `prettier --check`). Pas de `eslint-disable` / `oxlint-disable` sans commentaire qui justifie.
Config Prettier commune : pas de point-virgule, guillemets simples, `trailingComma: all`, 100 colonnes.
