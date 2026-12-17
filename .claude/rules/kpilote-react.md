---
paths:
  - "apps/kpilote-webapp/**"
  - "apps/kpilote-admin/**"
  - "packages/kpilote-ui/**"
---

# kpilote : React (webapp, admin, ui)

React 19, Vite, TanStack Router et Query, Tailwind, react-hook-form. Les règles communes (`kpilote-common.md`) s'appliquent aussi.

## Composants

### Un composant est une `function` aux props typées dans la signature
`export function CommentaireCard({ commentaire, canWrite }: { commentaire: CommentaireApiModel; canWrite: boolean })`. Type `XxxProps` nommé seulement quand la liste est longue. Jamais `FC<Props>` / `FunctionComponent`, jamais d'`export default`.
Pourquoi : forme constante des trois projets (aucun `FC`, aucun composant fléché) ; `FC` n'apporte rien depuis React 18.
- Exception : une limite d'erreur est une classe (React n'offre pas de hook pour `getDerivedStateFromError`). Il n'en existe qu'une, `@pilote/kpilote-ui/ErrorBoundary` : on la réutilise avec un `fallback` plutôt que d'en écrire une autre.

### Un fichier `.tsx` par composant, en PascalCase ; dossiers en kebab-case
`components/import-valeurs/ImportValeursModal.tsx`. Les fichiers `.ts` sont en camelCase. La règle vaut aussi pour les sous-composants privés d'un écran (un chargeur qui attend une donnée, un bandeau, une ligne) : un fichier ne déclare qu'un composant.
Pourquoi : un sous-composant caché au fond d'un fichier ne se trouve pas, ne se réutilise pas, et laisse le fichier grossir jusqu'à mêler chargement, formulaire et écriture.

### Un composant par variante métier, pas un composant aiguillé par un type
Quand un composant teste le même type ou le même booléen à plusieurs endroits (titre, champs affichés, enregistrement), on en fait un composant par variante et on extrait ce qu'elles partagent (un champ, la liste des boutons, une fonction de calcul). Un composant existant construit ainsi n'est pas un modèle à recopier : on le découpe quand on le reprend.
Pourquoi : chaque test du type est un endroit où les variantes se mélangent ; une variante se lit et se change seule, et le commun se teste une fois.
- À faire : une modale par type d'écriture (niveau de confiance, commentaire) qui partagent le champ de texte riche et les boutons.
- À éviter : `EditeurCommentaire` (`components/commentaires/EditeurCommentaire.tsx`), un formulaire unique aiguillé par `avecNiveauConfiance` dans le titre, les champs et l'enregistrement.

### Un hook, un contexte ou un état par parcours, pas un regroupement aiguillé par `kind`
La règle précédente vaut au-delà des composants. Deux parcours (ouvrir la modale du niveau de confiance, ouvrir celle du commentaire) ont chacun leur état, leur contexte et leur hook. On ne les réunit pas dans un provider unique qui expose une union `{ kind, ... }`, ni dans un hook qui renvoie toutes les actions d'un écran.
Pourquoi : un regroupement oblige chaque appelant à porter ce dont il n'a pas besoin (une requête, une branche du `kind`), et son nom ne peut plus rien dire de précis. Deux petits contextes se lisent sans connaître l'autre.
- À faire : un provider et un hook `open` par modale ; l'appelant choisit celui dont il a besoin.
- À éviter : un provider de « modales d'écriture » qui garde `{ kind: 'niveau' | 'commentaire', commentaire }`, un hook `useEcritures` qui renvoie trois ouvertures et charge deux brouillons pour qui n'en veut qu'un.
- Quand on remonte un état existant pour le partager, on ne le déplace pas tel quel : on le remet à cette règle au passage.

### La donnée se lit et se calcule au plus près de son usage
Un composant lit lui-même la requête dont il affiche le résultat et appelle lui-même la fonction pure qui la dérive. Un parent ne charge ni ne calcule une donnée pour la seule raison de la passer à un enfant : la requête est en cache, la lire deux fois ne coûte rien.
Pourquoi : le parent garde des props d'identité (`indicateurId`, `individuId`) et reste lisible ; l'enfant se déplace ou se réutilise sans emporter le calcul de son parent.
- À faire : le composant de comparaison lit les valeurs remarquables et construit sa vue ; le panneau de synthèse lui passe les identifiants.
- À éviter : le panneau qui lit les valeurs remarquables, calcule la vue et la passe en prop, alors qu'il ne s'en sert nulle part ailleurs.
- Exception : une donnée que le parent utilise lui-même, ou qui décide de ce qu'il affiche (masquer tout un bloc), reste lue par le parent.

### UI partagée, classes et couleurs
Les composants génériques viennent de `@pilote/kpilote-ui/<Composant>` (import par sous-chemin). Les classes se combinent avec `clsxm(base, className)`. Pas de couleur en dur (`bg-[#fdecec]`) : tokens du thème (`text-text-muted`, `red-marianne`).
Pourquoi : une seule source pour le thème ; une couleur en dur échappe au design system.

### Cacher plutôt que désactiver quand une permission manque
Si le principal n'a pas le droit, le composant renvoie `null`. `disabled` reste pour un état transitoire (mutation en cours, formulaire invalide).
Pourquoi : un bouton grisé dit « possible plus tard » ; pour un droit absent, c'est trompeur.
- À faire : `canWrite ? <Button ...>Ajouter</Button> : null`, puis `disabled={creer.isPending}` sur le bouton visible.

## Hooks et dérivation d'état

### Un hook ne fait que lire les requêtes ; la dérivation va dans une fonction pure testée
Le hook appelle `useQuery` / `useSuspenseQuery` et passe les données brutes à une fonction pure (`undefined` = pas encore chargé) qui calcule l'état. La fonction pure a son `*.test.ts`.
Pourquoi : la logique se teste sans rendu ni mock de requête ; le hook reste du câblage lisible.
- À faire (`queries/mePermissions.ts`) :
  ```ts
  export const useCanWriteDataIndicateur = (indicateurId: string): boolean => {
    const { data } = useSuspenseQuery(mePermissionsQueryOptions())
    return canWriteDataIndicateur({ permissions: data, indicateurId })
  }
  ```
- À éviter : de la dérivation dans le hook (`useImportValeurs.ts` calcule `parseResult` par un ternaire imbriqué au lieu de le laisser à `deriverEtatImport`, `useCentreAideCommands.ts` enchaîne quatre `useMemo` de filtrage et de construction).

### Un enchaînement d'écritures : une fonction pure décide, un hook exécute
Quand une action enchaîne plusieurs écritures selon l'état (créer d'abord un brouillon, créer ou modifier un niveau, publier ou non), une fonction pure calcule les étapes à partir des données et du choix de l'utilisateur, et un hook les exécute avec les mutations. Le composant n'appelle que le hook.
Pourquoi : les cas (élément neuf ou existant, valeur inchangée, publication) se testent en unitaire ; dans le composant, ils se mêlent au formulaire et ne se testent pas.
- À éviter : `soumettre` de `components/commentaires/EditeurCommentaire.tsx`, qui décide et exécute les écritures dans le composant.

## Data fetching

### Appels API dans `api/`, query options dans `queries/`
`api/<ressource>.ts` exporte des `fetchX` / `upsertX` qui valident la réponse avec le schéma zod de `@pilote/kpilote-shared`. `queries/<ressource>.ts` exporte des factories `xQueryOptions(...)` construites avec `queryOptions` (clé, `queryFn`, `staleTime`).
Pourquoi : une seule définition de clé et de fetch par lecture, réutilisée par les loaders et les composants.

### `useSuspenseQuery` par défaut
`useQuery` seulement quand la requête est conditionnelle (`enabled:`), ou pour un bloc secondaire qui s'affiche avant sa donnée (exception des loaders dans `kpilote-webapp.md`).

### Une mutation se déclenche par `mutate`, ses suites passent par `onSuccess` et `onError`
Le composant appelle `mutation.mutate(variables, { onSuccess, onError })` : le toast de succès, la fermeture de la modale et la traduction des erreurs vivent dans ces callbacks. Pas de `try { await mutation.mutateAsync(...) } catch`.
Pourquoi : le flux d'erreur de TanStack Query reste le seul ; un `catch` vide avale l'erreur sans le dire, et un `catch` qui traite l'erreur double celui du hook.
- À faire : `onSubmit` de `components/import-valeurs/ImportValeursModal.tsx`
- Exception : plusieurs écritures qui doivent s'enchaîner dans un même handler, la seconde n'ayant de sens que si la première a réussi. `mutateAsync` en séquence reste alors plus lisible que des `mutate` imbriqués dans des `onSuccess` ; les erreurs sont signalées par les `onError` des hooks, et le `catch` ne sert qu'à arrêter l'enchaînement (`soumettre` de `components/commentaires/EditeurCommentaire.tsx`, niveau de confiance puis commentaire).

### Formulaires avec react-hook-form et zod
Tout formulaire passe par `useForm({ resolver: zodResolver(schema) })`, y compris un mini-formulaire d'un seul champ dans un popover : jamais de `useState` pour la valeur d'un champ, jamais de validation recalculée à la main dans le rendu. La conversion et les messages d'erreur vivent dans le schéma (`transform` + `addIssue`), `formState.errors` les affiche ; `mode: 'onChange'` quand l'erreur doit apparaître pendant la saisie. Un champ contrôlé se branche par `Controller`, jamais par un `input` caché. Les champs viennent de `@pilote/kpilote-ui/Field*`, pas d'`<input>` stylé à la main.
Pourquoi : un `useState` par champ refait à la main la validation, l'état d'erreur et la soumission, chaque fois un peu différemment.
- À faire : `ValeurEditor` de `components/import-valeurs/CelluleEditor.tsx` (texte saisi converti en nombre par le schéma, `FieldInput` avec `error`)
- À éviter : `const [texte, setTexte] = useState(...)` puis `const showError = texte.trim() !== '' && parseNombre(texte) === null` dans le rendu

### Une modale de formulaire passe par `ModaleForm`
`@pilote/kpilote-ui/ModaleForm` relie `Modale` et react-hook-form (validation, désactivation pendant l'envoi, remise à zéro à la fermeture). Si elle ne couvre pas le besoin (plusieurs boutons, un état d'envoi externe), on propose de l'étendre au lieu de recâbler `Modale`, `useForm` et un pied de modale à la main ; l'extension se discute avant d'être écrite, comme tout code transverse.
Pourquoi : chaque câblage à la main refait la désactivation des boutons et le passage par `handleSubmit`, un peu différemment à chaque fois.
- À faire : `MediaInsertModal` (`kpilote-admin/src/components/centre-aide/MediaInsertModal.tsx`)

## Tests

### Vitest colocalisé, priorité aux fonctions pures
`x.test.ts` à côté de `x.ts` ; on teste d'abord les fonctions pures de dérivation. Intitulés `it(...)` en français.
