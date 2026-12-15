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
- Exception : une donnée secondaire de l'écran, plus coûteuse que le reste (un bloc de compteurs sur tout un périmètre au-dessus d'une liste paginée), n'est pas attendue par le loader : la page s'afficherait au rythme du plus lent. Son composant la lit par `useSuspenseQuery`, sous un `Suspense` dont le `fallback` est un squelette de la taille du bloc (jamais un message « Chargement en cours »), et sous une `ErrorBoundary` (`@pilote/kpilote-ui/ErrorBoundary`) qui n'affiche que son bloc en erreur.
- À faire : `SituationOverview` et `SituationOverviewSkeleton` dans la route du tableau de bord (`routes/_authenticated/indicateurs/index.tsx`).

## Mutations

### Un hook par écriture dans `mutations/`
`useMutation` + invalidation des clés concernées + toast `onError` en français (`mutations/niveauConfiance.ts`).

## Tests

MSW est global (`vitest.setup.ts`, `tests/server.ts`) ; les données viennent des factories `buildX` de `tests/factories/`.
