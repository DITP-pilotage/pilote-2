---
paths:
  - "apps/kpilote-webapp/**"
---

# kpilote-webapp

Les règles `kpilote-common.md` et `kpilote-react.md` s'appliquent aussi.

## Structure

`src/routes/` (file-based TanStack Router, segments en kebab-case et en français), `api/` (client `ky` `apiClient`, appels directs à l'API avec Bearer), `queries/` (lecture), `mutations/` (écriture), `components/<domaine>/`, `lib/` (logique pure), `server/` (BFF Hono, auth uniquement), `tests/` (factories et serveur MSW). Alias `@/*` vers `src/*`.

## Routes

### Le composant de page est une fonction locale du fichier de route
`function IndicateurComponent()` passée à `component:` ; `errorComponent: RouteError`, `pendingComponent` quand le chargement se voit.

### Les loaders appellent des fonctions `loadX({ queryClient, ... })`
Définies dans `queries/` à côté des query options (`loadIndicateur({ queryClient, indicateurId })`), elles appellent `fetchQuery` ou `ensureQueryData`.
Pourquoi : le loader et le composant partagent la même définition de requête.
- Exception : une donnée secondaire de l'écran, plus coûteuse que le reste (un bloc de compteurs sur tout un périmètre au-dessus d'une liste paginée), n'est pas attendue par le loader : la page s'afficherait au rythme du plus lent. Le bloc s'affiche tout de suite, avec son cadre, ses titres et ses libellés : son composant lit la donnée par `useQuery` avec `placeholderData: keepPreviousData` et `throwOnError: true`, sous une `ErrorBoundary` (`@pilote/kpilote-ui/ErrorBoundary`) qui n'affiche que son bloc en erreur.
  Pourquoi : un squelette de tout le bloc, puis le bloc, font deux affichages qui se remplacent ; avec le cadre déjà en place, seuls les nombres changent.
  - Tant que la donnée n'est pas arrivée, seuls les nombres, et un libellé dont l'accord en dépend, cèdent la place à `NumberSkeleton` (`@pilote/kpilote-ui/NumberSkeleton`) : invisible pendant 400 ms en gardant sa place, puis il apparaît. Un chargement plus court ne montre rien et ne décale rien. Jamais de message « Chargement en cours ».
  - Quand les paramètres de la requête changent (un filtre, une sélection), `keepPreviousData` garde les valeurs précédentes telles quelles jusqu'aux nouvelles, sans fondu (seulement `aria-busy`). Ce qui doit suivre la liste (le total d'une description) lit les paramètres à jour.
  - À faire : `SituationOverview` dans la route du tableau de bord (`routes/_authenticated/indicateurs/index.tsx`).

## Mutations

### Un hook par écriture dans `mutations/`
`useMutation` + invalidation des clés concernées + toast `onError` en français (`mutations/niveauConfiance.ts`).

## Tests

MSW est global (`vitest.setup.ts`, `tests/server.ts`) ; les données viennent des factories `buildX` de `tests/factories/`.
