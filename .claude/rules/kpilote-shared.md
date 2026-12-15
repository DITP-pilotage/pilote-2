---
paths:
  - "packages/kpilote-shared/**"
---

# kpilote-shared

Schémas zod et logique pure partagés entre l'API et les fronts. Pas de build : chaque fichier est exposé tel quel. Les règles communes (`kpilote-common.md`) s'appliquent aussi.

## Structure

### Un fichier par domaine, exposé par sous-chemin
`src/collection.ts` est déclaré dans `package.json` (`"./collection": { "types": ..., "default": "./src/collection.ts" }`) et s'importe par `@pilote/kpilote-shared/collection`. Pas de barrel ni d'`index.ts`. Un nouveau fichier public ajoute son entrée dans `exports`.

### Un schéma partagé par plusieurs domaines vit dans le fichier du domaine qu'il décrit
Pas dans le fichier de son premier consommateur. Quand un deuxième domaine en a besoin et qu'il vit ailleurs, on le déplace avant de l'importer.
Pourquoi : un fichier qui en importe un autre pour un schéma hors de son domaine hérite de toutes ses dépendances, jusqu'au cycle d'imports ; les schémas zod se construisent au chargement, et un cycle en lit un avant qu'il existe.
- À faire : `individusSelectionnesSchema` et `individuLuSchema` dans `individu.ts`, lus par `valeurAvancement.ts` et `niveauConfiance.ts`.
- À éviter : les mêmes schémas dans `valeurAvancement.ts`, qui faisait dépendre le niveau de confiance des valeurs et des indicateurs, et la situation des indicateurs d'un cycle.

### Rien de spécifique à un runtime
Pas d'import de Prisma, Hono, React ni de `node:*` : le code tourne côté serveur et côté navigateur.

## Schémas zod

### Schéma en camelCase suffixé `Schema`, type en PascalCase sans suffixe, juste en dessous
- À faire :
  ```ts
  export const collectionApiModelSchema = z.object({ ... })
  export type CollectionApiModel = z.infer<typeof collectionApiModelSchema>
  ```
Suffixes : `ApiModelSchema` (réponse), `BodySchema` (corps), `QuerySchema` (query string). Les schémas de params de route restent dans l'API.

### Champs documentés par `.describe()` en français
Pourquoi : la description alimente l'OpenAPI et les outils de l'assistant.

### `.openapi(...)` côté API seulement
Shared ne dépend pas de `@hono/zod-openapi` ; l'API enveloppe le schéma dans `routes.ts`.

## Logique pure

### Fonctions fléchées exportées, type de retour explicite, test colocalisé
`export const buildEventRequest = (...): EventRequest => ...` ; `x.test.ts` à côté de `x.ts` pour toute logique non triviale.
