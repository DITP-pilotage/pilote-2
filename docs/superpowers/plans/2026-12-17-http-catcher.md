# http-catcher Implementation Plan

> **For agentic workers:** exécution inline (superpowers:executing-plans), choix permanent du user. Les étapes sont des cases à cocher (`- [ ]`).

**Goal:** Un module local `apps/http-catcher` qui reçoit les requêtes HTTP à la place d'un service externe, les garde dans son Postgres et les affiche en direct, avec une lecture décodée des envois Matomo de pilote-ppg et kpilote-webapp.

**Architecture:** Une app Hono (réception `/in/<source>/…`, API `/api/…`, flux SSE) servie par le serveur de dev de Vite via `@hono/vite-dev-server`, et une SPA React sur le même serveur. Les routes reçoivent leur dépôt et leur diffuseur par injection (`createApp`) : les tests passent par `app.request` avec un dépôt en mémoire, la production locale branche un dépôt `pg`. Le décodage Matomo est une fonction pure, calculée à la lecture.

**Tech Stack:** TypeScript, Hono, `@hono/vite-dev-server`, Vite, React 19, TanStack Query, Tailwind 4, `pg`, zod, Vitest, oxlint, prettier, portless.

**Spec:** `docs/superpowers/specs/2026-12-17-http-catcher-design.md`

## Global Constraints

- Le module n'importe rien de `@pilote/kpilote-*` ni de pilote-ppg, et n'est importé par personne.
- Dépendances : uniquement des paquets déjà au lockfile, avec les mêmes spécificateurs de version que `apps/kpilote-admin/package.json` (et `apps/kpilote-api/package.json` pour `pg` et `@types/pg`). Après `pnpm install`, `git diff pnpm-lock.yaml` ne doit montrer qu'un nouvel `importers` : aucune version existante ne bouge.
- Pas de script `build`, `start` ni `deploy:*` dans le module.
- Conventions de `.claude/rules/kpilote-common.md` et `kpilote-react.md` par analogie : technique en anglais, exports nommés, fonctions fléchées exportées avec type de retour, paramètres en objet nommé dès deux paramètres, pas de nom d'une ou deux lettres, pas de ternaire imbriqué, pas de `&&` et `||` mélangés, valeur inconnue lue par zod, un composant React par fichier (`function`, props typées dans la signature), pas de `as never` ni `as unknown`.
- `tsconfig` strict avec `exactOptionalPropertyTypes` : un filtre facultatif se type `source: string | undefined`, pas `source?: string`.
- Textes affichés et messages d'erreur en français, sans tiret cadratin, points de suspension « … ».
- Thème clair uniquement. Couleurs par tokens déclarés dans `@theme`, jamais de couleur en dur dans une classe.
- Prettier sur les fichiers modifiés seulement. `pnpm -F <paquet> lint` et les tests passent avant chaque commit.
- Commits par la compétence `commit-billable`, en français, `type(scope): description`. Aucune mention d'outil d'assistance dans un commit, une branche ou une PR.
- Docker : ne jamais lancer, arrêter ni modifier un conteneur. C'est le développeur qui lance `docker compose up -d`.
- Ne pas piloter de navigateur pour vérifier l'écran : le développeur le teste lui-même.
- Valeurs fixées par la spec : port Postgres `5436` publié sur `127.0.0.1`, corps coupé à `1 Mo` (1 048 576 octets), `limit` 200 par défaut et 500 au plus, 500 lignes au plus à l'écran, source `^[a-z0-9-]+$`, hôte `https://http-catcher.localhost`.

## Review Focus

1. **Corps binaire ou contenant un octet nul.** Postgres refuse `\u0000` dans un `text` : la requête doit quand même être enregistrée, octets nuls retirés. Test en tâche 3.
2. **Chemin capté qui ressemble à un fichier statique** (`/in/ppg/app.js`, `/in/ppg/pixel.png`). Il doit arriver à Hono, pas à Vite ; `/inbox` ne doit pas y aller. Test en tâche 1.
3. **Base éteinte** (conteneur non lancé). La réception répond 500 avec un message, la lecture aussi, et l'écran dit quoi faire au lieu de rester blanc. Tests en tâches 3 et 4, état d'erreur en tâche 6.
4. **Requête reçue pendant le chargement de l'historique, ou reconnexion du flux.** Pas de doublon à l'écran : la fusion dédoublonne par `id`. Test en tâche 6.
5. **Envoi Matomo de forme inattendue** : `e_n` avec un `?` sans `=`, encodage `%` invalide, paramètres dans le corps seulement, `rec` absent. Le décodage ne lève jamais et retombe sur une forme lisible. Tests en tâche 2.

---

## Structure des fichiers

```
apps/http-catcher/
  package.json  tsconfig.json  vite.config.ts  vitest.config.ts
  .oxlintrc.json  .prettierrc  .gitignore  .env.example
  docker-compose.yml  index.html  README.md
  src/
    index.css               tokens du thème
    main.tsx                montage React + QueryClient
    shared/
      capturedRequest.ts    schémas zod et types échangés entre serveur et client
      decodeRequest.ts      lecture Matomo (pure)        + decodeRequest.test.ts
      limits.ts             constantes de la spec
    server/
      honoPaths.ts          regex d'exclusion du dev server  + honoPaths.test.ts
      redactHeaders.ts      masquage des en-têtes sensibles  + redactHeaders.test.ts
      repository.ts         type du dépôt + dépôt en mémoire
      broadcaster.ts        diffuseur en mémoire
      createApp.ts          routes Hono (dépôt injecté)      + createApp.test.ts
      pgRepository.ts       dépôt Postgres
      env.ts                HTTP_CATCHER_DATABASE_URL
      app.ts                câblage réel, exporté pour Vite
    client/
      api/requests.ts       fetchRequests, fetchSources, deleteRequests
      queries/requests.ts   query options
      mutations/clearRequests.ts
      lib/liveRequests.ts   fusion d'une requête reçue en direct (pure) + test
      lib/describeRequest.ts libellé et résumé d'une ligne (pure)       + test
      lib/useRequestStream.ts  EventSource vers le cache
      lib/useSourceFilter.ts   filtre porté par l'URL
      components/           App, RequestList, RequestRow, RequestDetail,
                            SourceFilter, ClearButton, LiveIndicator, EmptyState
```

Les trois branches sont **empilées** (module, puis ppg, puis kpilote-webapp) : la branche du haut porte tout ce qu'il faut pour recetter en local. Chaque PR reste lisible seule.

---

## Branche 1 : `feat/http-catcher` (depuis `dev`)

### Task 1 : Socle du module

**Files:**
- Create: `apps/http-catcher/package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `.oxlintrc.json`, `.prettierrc`, `.gitignore`, `index.html`, `src/main.tsx`, `src/index.css`, `src/vite-env.d.ts`, `src/server/honoPaths.ts`, `src/server/app.ts`
- Test: `apps/http-catcher/src/server/honoPaths.test.ts`
- Modify: `package.json` (racine, script `dev:http-catcher`)

**Interfaces:**
- Produces: `HONO_PATHS_EXCLUDE: RegExp` (`src/server/honoPaths.ts`) ; `app: Hono` exporté par `src/server/app.ts` (provisoire : `/healthz` seul, remplacé en tâche 5).

- [ ] **Step 1 : Créer la branche.** `git switch -c feat/http-catcher`

- [ ] **Step 2 : Écrire `package.json`.** Nom `@pilote/http-catcher`, `"portless": "http-catcher"`, `private`, `"type": "module"`, `engines.node` identique à kpilote-admin. Scripts :

```json
{
  "dev": "portless http-catcher vite",
  "typecheck": "tsc --noEmit",
  "lint": "oxlint --type-aware src && tsc --noEmit && prettier --check .",
  "lint:fix": "oxlint --type-aware src --fix",
  "format": "prettier --write .",
  "format:check": "prettier --check .",
  "test": "vitest run",
  "test:watch": "vitest"
}
```

Dépendances : `hono`, `pg`, `react`, `react-dom`, `@tanstack/react-query`, `zod`. Dev : `@hono/vite-dev-server`, `@tailwindcss/vite`, `tailwindcss`, `@vitejs/plugin-react`, `vite`, `vitest`, `typescript`, `oxlint`, `oxlint-tsgolint`, `prettier`, `portless`, `@types/node`, `@types/pg`, `@types/react`, `@types/react-dom`. Spécificateurs recopiés de kpilote-admin (et kpilote-api pour `pg`, `@types/pg`).

- [ ] **Step 3 : Recopier la configuration de kpilote-admin en l'allégeant.**
  - `.prettierrc` : identique.
  - `.oxlintrc.json` : identique, sans `src/routeTree.gen.ts` dans `ignorePatterns` et avec `"typescript/only-throw-error": "error"` (sans la liste `allow` de TanStack Router).
  - `tsconfig.json` : identique, `types` réduit à `["vite/client", "node", "vitest/globals"]`, `include` réduit à `["src", "vite.config.ts", "vitest.config.ts"]`.
  - `.gitignore` : `node_modules/`, `coverage/`, `*.tsbuildinfo`, `.env`, `.env.local`.
  - `vitest.config.ts` : alias `@` vers `./src`, `environment: 'node'`, `globals: true`, pas de plugin React.

- [ ] **Step 4 : Écrire le test de `HONO_PATHS_EXCLUDE`** (`src/server/honoPaths.test.ts`). La regex liste ce que Vite garde pour lui : tout sauf `/in…` et `/api…`.

```ts
it.each(['/in/ppg/matomo.php', '/in/ppg/app.js', '/in/ppg/pixel.png', '/in/ppg', '/api/requests', '/api/requests/stream'])(
  'laisse %s à Hono',
  (path) => expect(HONO_PATHS_EXCLUDE.test(path)).toBe(false),
)
it.each(['/', '/index.html', '/src/main.tsx', '/@vite/client', '/inbox', '/apiary', '/node_modules/.vite/deps/react.js'])(
  'garde %s pour Vite',
  (path) => expect(HONO_PATHS_EXCLUDE.test(path)).toBe(true),
)
```

- [ ] **Step 5 : Lancer le test, il échoue** (module introuvable). `pnpm -F @pilote/http-catcher test` après `pnpm install` (étape 8 d'abord si rien n'est installé).

- [ ] **Step 6 : Écrire `src/server/honoPaths.ts`.** `export const HONO_PATHS_EXCLUDE: RegExp = /^\/(?!in(\/|$)|api(\/|$)).*/`, avec un commentaire sur le pourquoi (un chemin capté peut finir en `.js` : la liste d'extensions de kpilote-admin ne convient pas).

- [ ] **Step 7 : Écrire `vite.config.ts`, `index.html`, `src/main.tsx`, `src/index.css`, `src/vite-env.d.ts`, `src/server/app.ts`.**
  - `vite.config.ts` : `server: { cors: false }`, plugins `react()`, `tailwindcss()`, `devServer({ entry: 'src/server/app.ts', export: 'app', exclude: [HONO_PATHS_EXCLUDE] })`, alias `@`. Pas de bloc `build`.
  - `index.html` : `lang="fr"`, titre `http-catcher`, `<div id="root">`, script `/src/main.tsx`. Pas de police distante.
  - `src/index.css` : `@import 'tailwindcss';` puis un `@theme` qui déclare les tokens `--color-surface`, `--color-surface-raised`, `--color-border`, `--color-text`, `--color-text-muted`, `--color-accent`, `--color-success`, `--color-danger`, `--font-sans` (pile système) et `--font-mono`.
  - `src/main.tsx` : `QueryClientProvider` autour d'un `<h1>Requêtes captées</h1>` provisoire.
  - `src/server/app.ts` : `export const app = new Hono()` avec `app.get('/api/healthz', …)` qui répond `ok`.

- [ ] **Step 8 : Installer et vérifier le lockfile.** `pnpm install`, puis `git diff --stat pnpm-lock.yaml`. Attendu : seul un bloc `importers: apps/http-catcher` est ajouté ; aucune ligne de version existante n'est modifiée. Si une version bouge, aligner le spécificateur fautif sur celui de l'app de référence.

- [ ] **Step 9 : Ajouter le script racine.** Dans `package.json` : `"dev:http-catcher": "pnpm -F @pilote/http-catcher dev"`, après `dev:kpilote-webapp`.

- [ ] **Step 10 : Vérifier.** `pnpm -F @pilote/http-catcher test` : 13 tests verts. `pnpm -F @pilote/http-catcher lint` : aucune erreur.

- [ ] **Step 11 : Commit.** Inclure la spec et ce plan. `feat(http-catcher): socle du module local de capture des requêtes`

### Task 2 : Types partagés et lecture Matomo

**Files:**
- Create: `apps/http-catcher/src/shared/capturedRequest.ts`, `src/shared/limits.ts`, `src/shared/decodeRequest.ts`
- Test: `apps/http-catcher/src/shared/decodeRequest.test.ts`

**Interfaces:**
- Produces (`shared/limits.ts`) : `MAX_BODY_BYTES = 1_048_576`, `DEFAULT_LIMIT = 200`, `MAX_LIMIT = 500`, `MAX_LIVE_ROWS = 500`, `SOURCE_PATTERN = /^[a-z0-9-]+$/`.
- Produces (`shared/capturedRequest.ts`), chaque schéma suivi de son type inféré :

```ts
capturedRequestSchema = z.object({
  id: z.string(),            // bigint Postgres, gardé en chaîne
  receivedAt: z.string(),    // ISO 8601
  source: z.string(), method: z.string(), path: z.string(), queryString: z.string(),
  headers: z.record(z.string(), z.string()),
  body: z.string().nullable(), bodyTruncated: z.boolean(),
})                                                  // CapturedRequest
matomoDimensionSchema = z.object({ slot: z.number().int(), value: z.string() })
contextEntrySchema = z.object({ key: z.string(), value: z.string() })
decodedRequestSchema = z.discriminatedUnion('kind', [
  { kind: 'matomo-event', siteId: string|null, category: string, action: string,
    name: string|null, value: string|null, url: string|null, pageTitle: string|null,
    dimensions: MatomoDimension[], context: ContextEntry[] },
  { kind: 'matomo-page-view', siteId: string|null, url: string|null, pageTitle: string|null,
    dimensions: MatomoDimension[], context: ContextEntry[] },
  { kind: 'raw' },
])                                                  // DecodedRequest
capturedRequestViewSchema = capturedRequestSchema.extend({ decoded: decodedRequestSchema })  // CapturedRequestView
capturedRequestViewListSchema = z.array(capturedRequestViewSchema)
sourceListSchema = z.array(z.string())
errorResponseSchema = z.object({ message: z.string() })
```

- Produces (`shared/decodeRequest.ts`) :
  `decodeRequest(request: Pick<CapturedRequest, 'path' | 'queryString' | 'headers' | 'body'>): DecodedRequest`
  `toView(request: CapturedRequest): CapturedRequestView` (ajoute `decoded`).

- [ ] **Step 1 : Écrire les tests** (`decodeRequest.test.ts`). Un helper local `buildRequest(overrides)` fournit `path: '/matomo.php'`, `queryString: ''`, `headers: {}`, `body: null`. Cas, chacun avec `toEqual` sur l'objet entier :

  - `décode un événement ppg avec ses dimensions` : `idsite=103&rec=1&apiv=1&dimension4=DITP&dimension1=dev&e_c=assistant_ia&e_a=ouvrir&e_n=bouton_flottant&url=https%3A%2F%2Fpilote.modernisation.localhost%2Faccueil&rand=42` donne `{ kind: 'matomo-event', siteId: '103', category: 'assistant_ia', action: 'ouvrir', name: 'bouton_flottant', value: null, url: 'https://pilote.modernisation.localhost/accueil', pageTitle: null, dimensions: [{ slot: 1, value: 'dev' }, { slot: 4, value: 'DITP' }], context: [] }`.
  - `sépare le contexte replié dans le nom d'un événement` : `e_n=indicateur.open%3Fentity_id%3DIND-506%26source%3Ddashboard` donne `name: 'indicateur.open'`, `context: [{ key: 'entity_id', value: 'IND-506' }, { key: 'source', value: 'dashboard' }]`.
  - `garde un « + » du contexte replié` : `e_n=recherche%3Fterme%3Da%2Bb` donne `context: [{ key: 'terme', value: 'a+b' }]`.
  - `garde entier un nom dont le « ? » n'est pas suivi de paires` : `e_n=pourquoi%3F` donne `name: 'pourquoi?'`, `context: []`.
  - `lit la valeur d'un événement` : `e_v=3` donne `value: '3'`.
  - `décode une page vue et lit les paramètres de son URL` : `idsite=7&rec=1&action_name=Accueil&url=https%3A%2F%2Fkpilote.modernisation.localhost%2Findicateurs%3Fapp_area%3Dwebapp` donne `{ kind: 'matomo-page-view', siteId: '7', url: 'https://kpilote.modernisation.localhost/indicateurs?app_area=webapp', pageTitle: 'Accueil', dimensions: [], context: [{ key: 'app_area', value: 'webapp' }] }`.
  - `reconnaît piwik.php` : `path: '/piwik.php'`, `rec=1` donne `kind: 'matomo-page-view'`.
  - `lit les paramètres du corps en x-www-form-urlencoded` : `queryString: ''`, `headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' }`, `body: 'idsite=1&rec=1&e_c=a&e_a=b'` donne `kind: 'matomo-event'`, `category: 'a'`.
  - `préfère la query string au corps pour une même clé` : `e_a=query` en query string, `e_a=body` dans le corps, donne `action: 'query'`.
  - `rend raw sans rec=1` : `/matomo.php?idsite=1` donne `{ kind: 'raw' }`.
  - `rend raw pour un autre chemin` : `path: '/v3/smtp/email'`, `rec=1` donne `{ kind: 'raw' }`.
  - `ne lève pas sur un encodage invalide` : `queryString: 'rec=1&e_c=%E0%A4%A&e_a=x'` : `expect(() => decodeRequest(...)).not.toThrow()` et `kind: 'matomo-event'`.
  - `ignore une dimension au numéro non entier` : `dimensionX=a&dimension2=b` donne `dimensions: [{ slot: 2, value: 'b' }]`.

- [ ] **Step 2 : Lancer, les tests échouent.** `pnpm -F @pilote/http-catcher test src/shared`

- [ ] **Step 3 : Écrire `limits.ts`, `capturedRequest.ts`, `decodeRequest.ts`.** Règles que les tests ne fixent pas seuls :
  - Matomo si le chemin finit par `/matomo.php` ou `/piwik.php` **et** `rec` vaut `1`. Événement si `e_c` et `e_a` sont tous deux présents, page vue sinon.
  - Paramètres : `URLSearchParams` sur la query string, complétés (sans écraser) par ceux du corps quand `content-type` commence par `application/x-www-form-urlencoded`.
  - Contexte d'un événement : couper `e_n` au premier `?` ; le suffixe se lit à la main (`split('&')`, puis coupe au premier `=`), sans `URLSearchParams`, qui changerait un `+` en espace. Si aucune paire `cle=valeur` n'en sort, le nom reste entier.
  - Contexte d'une page vue : `URL.canParse(url)` puis les `searchParams` de l'URL ; `url` reste inchangée.

- [ ] **Step 4 : Les tests passent.** `pnpm -F @pilote/http-catcher test src/shared`

- [ ] **Step 5 : Lint puis commit.** `feat(http-catcher): lecture des envois Matomo captés`

### Task 3 : Réception des requêtes

**Files:**
- Create: `apps/http-catcher/src/server/redactHeaders.ts`, `src/server/repository.ts`, `src/server/broadcaster.ts`, `src/server/createApp.ts`
- Test: `src/server/redactHeaders.test.ts`, `src/server/createApp.test.ts`

**Interfaces:**
- Consumes: `CapturedRequest`, `CapturedRequestView`, `toView`, `MAX_BODY_BYTES`, `SOURCE_PATTERN`.
- Produces :

```ts
// redactHeaders.ts
export const REDACTED = '***'
export const redactHeaders = (headers: Record<string, string>): Record<string, string>

// repository.ts
export type NewCapturedRequest = Omit<CapturedRequest, 'id' | 'receivedAt'>
export type CapturedRequestRepository = {
  insert: (request: NewCapturedRequest) => Promise<CapturedRequest>
  list: (filter: { source: string | undefined; limit: number }) => Promise<CapturedRequest[]>  // id décroissant
  listSources: () => Promise<string[]>                                                          // triées
  deleteAll: (filter: { source: string | undefined }) => Promise<void>
}
export const createInMemoryRepository = (): CapturedRequestRepository

// broadcaster.ts
export type Broadcaster = {
  subscribe: (listener: (view: CapturedRequestView) => void) => () => void
  publish: (view: CapturedRequestView) => void
}
export const createBroadcaster = (): Broadcaster

// createApp.ts
export const createApp = ({ repository, broadcaster }: {
  repository: CapturedRequestRepository
  broadcaster: Broadcaster
}): Hono
```

- [ ] **Step 1 : Tests de `redactHeaders`.**
  - `masque authorization, cookie et proxy-authorization` : les trois valent `'***'`.
  - `masque tout en-tête dont le nom contient key, token ou secret` : `{ 'api-key': 'a', 'x-csrf-token': 'b', 'x-client-secret': 'c', 'X-API-KEY': 'd' }` valent tous `'***'`.
  - `laisse les autres en-têtes intacts` : `{ 'content-type': 'text/plain', origin: 'https://x.localhost' }` inchangé.

- [ ] **Step 2 : Tests de réception** (`createApp.test.ts`). Chaque test construit `createApp({ repository: createInMemoryRepository(), broadcaster: createBroadcaster() })` et appelle `app.request(...)`.
  - `enregistre une requête et répond 204` : `POST /in/ppg/matomo.php?rec=1&e_c=a` avec `Origin: https://pilote.modernisation.localhost`. Statut `204` ; `repository.list({ source: undefined, limit: 10 })` rend `[{ id: expect.any(String), receivedAt: expect.any(String), source: 'ppg', method: 'POST', path: '/matomo.php', queryString: 'rec=1&e_c=a', headers: expect.objectContaining({ origin: 'https://pilote.modernisation.localhost' }), body: null, bodyTruncated: false }]`.
  - `renvoie l'origine appelante avec les credentials` : en-têtes de réponse `access-control-allow-origin: https://pilote.modernisation.localhost`, `access-control-allow-credentials: true`, `vary: Origin`.
  - `enregistre le chemin « / » quand rien ne suit la source` : `GET /in/ppg` donne `path: '/'`.
  - `accepte toutes les méthodes` : `it.each(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])`, chacune enregistrée avec sa `method`.
  - `enregistre le corps en texte` : `POST` avec `body: '{"a":1}'` donne `body: '{"a":1}'`.
  - `coupe un corps au-delà de 1 Mo` : corps de `MAX_BODY_BYTES + 10` caractères ASCII donne `body` de longueur `MAX_BODY_BYTES` et `bodyTruncated: true`.
  - `retire les octets nuls d'un corps` : corps `'a\u0000b'` donne `body: 'ab'`.
  - `masque les en-têtes sensibles avant l'écriture` : `Authorization: Bearer x` donne `headers.authorization === '***'`.
  - `répond à une pré-requête CORS sans l'enregistrer` : `OPTIONS /in/ppg/matomo.php` avec `Origin`, `Access-Control-Request-Method: POST`, `Access-Control-Request-Headers: content-type`. Statut `204`, `access-control-allow-methods: POST`, `access-control-allow-headers: content-type`, et la liste du dépôt est `[]`.
  - `enregistre un OPTIONS qui n'est pas une pré-requête` : `OPTIONS /in/ppg/x` sans `Access-Control-Request-Method` donne une ligne `method: 'OPTIONS'`.
  - `refuse une source invalide sans rien enregistrer` : `it.each(['/in/PPG/x', '/in/a_b/x', '/in/a.b/x'])` donne `404`, corps `{ message: 'Source invalide.' }`, dépôt vide.
  - `diffuse la requête décodée` : un `listener` abonné au diffuseur reçoit une vue dont `decoded.kind === 'matomo-event'` après `POST /in/ppg/matomo.php?rec=1&e_c=a&e_a=b`.
  - `répond 500 quand l'écriture échoue` : dépôt dont `insert` rejette. Statut `500`, corps `{ message: "La requête n'a pas pu être enregistrée." }`, et le diffuseur n'a rien publié. Espionner `console.error` pour garder la sortie propre et vérifier qu'il est appelé.

- [ ] **Step 3 : Lancer, les tests échouent.** `pnpm -F @pilote/http-catcher test src/server`

- [ ] **Step 4 : Écrire les quatre fichiers.** Décisions que les tests ne fixent pas :
  - `redactHeaders` : noms comparés en minuscules ; exacts `authorization`, `cookie`, `proxy-authorization` ; ou nom contenant `key`, `token`, `secret`.
  - Dépôt en mémoire : identifiants croissants rendus en chaîne, `receivedAt` par `new Date().toISOString()`.
  - `createApp` : une seule route `app.all('/in/:source/*')` plus `app.all('/in/:source')`, traitées par le même handler. Le chemin enregistré est celui de l'URL sans le préfixe `/in/<source>` ; la query string est `new URL(context.req.url).search` sans son `?`. Le corps se lit par `arrayBuffer()`, se coupe en octets à `MAX_BODY_BYTES`, se décode par `TextDecoder`, puis perd ses `\u0000` ; un corps vide vaut `null`.
  - Les en-têtes CORS ne sont posés que par ce handler, jamais par un middleware global.

- [ ] **Step 5 : Les tests passent.** `pnpm -F @pilote/http-catcher test src/server`

- [ ] **Step 6 : Lint puis commit.** `feat(http-catcher): réception et enregistrement des requêtes sous /in`

### Task 4 : API de l'écran et flux en direct

**Files:**
- Modify: `apps/http-catcher/src/server/createApp.ts`
- Test: `apps/http-catcher/src/server/createApp.test.ts`

**Interfaces:**
- Consumes: tout ce que produit la tâche 3, `DEFAULT_LIMIT`, `MAX_LIMIT`, `SOURCE_PATTERN`.
- Produces (routes) :
  - `GET /api/requests?source=&limit=` : `CapturedRequestView[]`, plus récentes d'abord.
  - `GET /api/sources` : `string[]`.
  - `DELETE /api/requests?source=` : `204`.
  - `GET /api/requests/stream` : SSE, un événement nommé `request` par requête captée, `data` = la vue en JSON ; un événement `ping` toutes les 25 s (`STREAM_PING_MS = 25_000`).

- [ ] **Step 1 : Ajouter les tests.**
  - `liste les requêtes les plus récentes d'abord, décodées` : deux réceptions (`/in/ppg/a`, puis `/in/kpilote/matomo.php?rec=1`) ; `GET /api/requests` rend deux vues, la première de source `kpilote` avec `decoded.kind: 'matomo-page-view'`, la seconde de source `ppg` avec `decoded: { kind: 'raw' }`. La réponse passe `capturedRequestViewListSchema.parse`.
  - `filtre par source` : `GET /api/requests?source=ppg` ne rend que la ligne `ppg`.
  - `borne le nombre de lignes` : trois réceptions, `?limit=2` rend deux lignes.
  - `refuse un limit invalide` : `it.each(['0', '501', 'abc'])` donne `400` et un corps `{ message: expect.any(String) }`.
  - `refuse un filtre de source invalide` : `?source=A_B` donne `400`.
  - `liste les sources triées` : après `/in/ppg/x` et `/in/brevo/x`, `GET /api/sources` rend `['brevo', 'ppg']`.
  - `vide une source` : `DELETE /api/requests?source=ppg` donne `204`, il reste la ligne `brevo`.
  - `vide tout sans filtre` : `DELETE /api/requests` donne `204`, liste vide.
  - `n'ouvre pas l'API aux autres origines` : `GET /api/requests` avec `Origin: https://autre.localhost` n'a pas d'en-tête `access-control-allow-origin`.
  - `répond 500 quand la lecture échoue` : dépôt dont `list` rejette. `500`, corps `{ message: 'La base du catcher ne répond pas.' }`.
  - `pousse chaque requête captée dans le flux` : ouvrir `GET /api/requests/stream`, vérifier `content-type` commençant par `text/event-stream`, puis `POST /in/ppg/matomo.php?rec=1&e_c=a&e_a=b`, puis lire le corps au `reader` jusqu'à un bloc contenant `event: request` (délai de garde d'une seconde). Le bloc contient `"source":"ppg"` et `"kind":"matomo-event"`. Finir par `reader.cancel()`.

- [ ] **Step 2 : Lancer, les nouveaux tests échouent.**

- [ ] **Step 3 : Écrire les routes.**
  - Query validée par un schéma zod (`limit` : entier forcé, 1 à `MAX_LIMIT`, défaut `DEFAULT_LIMIT` ; `source` : facultative, conforme à `SOURCE_PATTERN`). Un échec rend `400` avec `{ message: 'Paramètres invalides.' }`.
  - Le flux utilise `streamSSE` de `hono/streaming`. L'abonnement au diffuseur est **la première instruction** de la fonction de flux, avant tout `await`, pour qu'aucune requête ne passe entre l'ouverture et l'abonnement. Le désabonnement et l'arrêt du minuteur de `ping` se font dans `stream.onAbort`.
  - Les erreurs du dépôt sont attrapées dans un seul `app.onError` limité aux chemins `/api/` (journal + `500`).

- [ ] **Step 4 : Tous les tests passent.** `pnpm -F @pilote/http-catcher test`

- [ ] **Step 5 : Lint puis commit.** `feat(http-catcher): lecture, vidage et flux en direct des requêtes captées`

### Task 5 : Postgres dédié et câblage

**Files:**
- Create: `apps/http-catcher/docker-compose.yml`, `.env.example`, `src/server/env.ts`, `src/server/pgRepository.ts`
- Modify: `apps/http-catcher/src/server/app.ts`

**Interfaces:**
- Consumes: `CapturedRequestRepository`, `createApp`, `createBroadcaster`.
- Produces: `createPgRepository({ pool }: { pool: Pool }): CapturedRequestRepository` ; `serverEnv.databaseUrl: string` ; `app: Hono` définitif.

- [ ] **Step 1 : `docker-compose.yml`.**

```yaml
services:
  postgres:
    image: postgres:17.9-alpine
    container_name: pilote_http_catcher_postgres
    ports:
      - '127.0.0.1:${POSTGRES_PORT:-5436}:5432'
    environment:
      POSTGRES_DB: postgres
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    volumes:
      - db_http_catcher:/var/lib/postgresql/data

volumes:
  db_http_catcher:
    driver: local
```

- [ ] **Step 2 : `.env.example` et `env.ts`.** `.env.example` : `HTTP_CATCHER_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5436/postgres` et `POSTGRES_PORT=5436`. `env.ts` : charger `.env` par `process.loadEnvFile()` seulement si le fichier existe (pas de dépendance `dotenv`), puis valider par zod avec la valeur de `.env.example` comme défaut de `HTTP_CATCHER_DATABASE_URL`.

- [ ] **Step 3 : `pgRepository.ts`.** Schéma appliqué une fois, par une promesse mémorisée attendue en tête de chaque méthode :

```sql
CREATE TABLE IF NOT EXISTS captured_request (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL,
  method text NOT NULL,
  path text NOT NULL,
  query_string text NOT NULL,
  headers jsonb NOT NULL,
  body text,
  body_truncated boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS captured_request_source_id_idx ON captured_request (source, id DESC);
```

  Requêtes paramétrées uniquement. Chaque ligne lue passe par un schéma zod de ligne (`id` en chaîne, `received_at` en `Date` converti en ISO, colonnes en snake_case converties en camelCase) avant d'être rendue : pas de cast. `list` trie par `id DESC`, `listSources` par `SELECT DISTINCT source … ORDER BY source`. Si la promesse de schéma échoue, elle est oubliée pour être retentée à l'appel suivant (la base peut être lancée après le serveur).

- [ ] **Step 4 : `app.ts`.** Le serveur de dev recharge ce module à chaque modification d'un fichier serveur : sans précaution, chaque rechargement ouvrirait un nouveau `Pool` et couperait les abonnés du flux. Le `Pool` et le diffuseur sont donc gardés sur `globalThis`, déclarés par `declare global { var httpCatcherRuntime: … | undefined }` et créés par `??=`. `export const app = createApp({ repository: createPgRepository({ pool }), broadcaster })`. Retirer le `/api/healthz` provisoire.

- [ ] **Step 5 : Vérifier.** `pnpm -F @pilote/http-catcher test` et `pnpm -F @pilote/http-catcher lint` verts. Le dépôt `pg` n'a pas de test automatisé (spec) : il est vérifié à la main en tâche 7.

- [ ] **Step 6 : Commit.** `feat(http-catcher): stockage des requêtes dans un Postgres dédié`

### Task 6 : Écran

**Files:**
- Create: `apps/http-catcher/src/client/api/requests.ts`, `client/queries/requests.ts`, `client/mutations/clearRequests.ts`, `client/lib/liveRequests.ts`, `client/lib/describeRequest.ts`, `client/lib/useRequestStream.ts`, `client/lib/useSourceFilter.ts`, `client/components/{App,RequestList,RequestRow,RequestDetail,SourceFilter,ClearButton,LiveIndicator,EmptyState}.tsx`
- Modify: `apps/http-catcher/src/main.tsx`
- Test: `client/lib/liveRequests.test.ts`, `client/lib/describeRequest.test.ts`

**Interfaces:**
- Consumes: schémas et types de `shared/capturedRequest.ts`, `MAX_LIVE_ROWS`, `SOURCE_PATTERN`.
- Produces :

```ts
// api/requests.ts : fetch + schéma zod ; une réponse non 2xx lève une Error portant le `message` du serveur
fetchRequests({ source }: { source: string | undefined }): Promise<CapturedRequestView[]>
fetchSources(): Promise<string[]>
deleteRequests({ source }: { source: string | undefined }): Promise<void>

// queries/requests.ts
requestsQueryOptions({ source })   // clé ['requests', source ?? null]
sourcesQueryOptions()              // clé ['sources']

// lib/liveRequests.ts
mergeLiveRequest({ current, incoming, source }: {
  current: CapturedRequestView[]; incoming: CapturedRequestView; source: string | undefined
}): CapturedRequestView[]

// lib/describeRequest.ts
describeRequest(view: CapturedRequestView): { label: string; summary: string; tags: string[] }

// lib/useRequestStream.ts
type StreamStatus = 'live' | 'disconnected'
useRequestStream({ source }: { source: string | undefined }): StreamStatus

// lib/useSourceFilter.ts
useSourceFilter(): { source: string | undefined; setSource: (source: string | undefined) => void }
```

- [ ] **Step 1 : Tests de `mergeLiveRequest`.** Un helper `buildView({ id, source })`.
  - `ajoute la requête reçue en tête` : `current` d'ids `['2', '1']`, `incoming` d'id `'3'` donne les ids `['3', '2', '1']`.
  - `ignore une requête déjà présente` : `incoming` d'id `'2'` rend `current` tel quel (même référence).
  - `ignore une requête d'une autre source que le filtre` : `source: 'ppg'`, `incoming.source: 'kpilote'` rend `current` tel quel.
  - `garde toutes les sources sans filtre` : `source: undefined` ajoute la requête.
  - `ne garde que les 500 lignes les plus récentes` : `current` de 500 vues, `incoming` neuve donne 500 vues, la première est `incoming`, la dernière d'avant a disparu.

- [ ] **Step 2 : Tests de `describeRequest`.**
  - `résume un événement Matomo` : `{ label: 'Matomo · événement', summary: 'assistant_ia / ouvrir / bouton_flottant', tags: ['dim 1=dev', 'dim 4=DITP'] }`.
  - `résume un événement sans nom` : `summary: 'navigation / clic'`.
  - `ajoute le contexte replié aux étiquettes` : `tags: ['entity_id=IND-506', 'source=dashboard']` après les dimensions.
  - `résume une page vue par son titre et son chemin` : `url: 'https://kpilote.modernisation.localhost/indicateurs?app_area=webapp'`, `pageTitle: 'Accueil'` donne `{ label: 'Matomo · page vue', summary: '« Accueil » /indicateurs', tags: ['app_area=webapp'] }`.
  - `résume une page vue sans titre par son chemin` : `summary: '/indicateurs'`.
  - `résume une requête brute par sa méthode et son chemin` : `{ label: 'POST', summary: '/v3/smtp/email', tags: [] }`.

- [ ] **Step 3 : Lancer, les tests échouent.** `pnpm -F @pilote/http-catcher test src/client`

- [ ] **Step 4 : Écrire `liveRequests.ts` et `describeRequest.ts`, les tests passent.**

- [ ] **Step 5 : Écrire l'accès aux données** (`api/`, `queries/`, `mutations/`, les deux hooks).
  - `useRequestStream` ouvre `new EventSource('/api/requests/stream')`. À chaque événement `request`, la donnée passe par `capturedRequestViewSchema.safeParse`, puis `queryClient.setQueryData(requestsQueryOptions({ source }).queryKey, …)` avec `mergeLiveRequest` ; si la source reçue n'est pas dans le cache des sources, invalider `['sources']`. `onerror` passe à `'disconnected'` ; `onopen` passe à `'live'` et, s'il suit une coupure, invalide `['requests']` pour recharger l'historique. Le hook ferme le flux au démontage.
  - `useSourceFilter` lit `?source=` par zod (`SOURCE_PATTERN`, sinon `undefined`) et l'écrit par `history.replaceState`.
  - `useClearRequests` : `useMutation` sur `deleteRequests`, qui invalide `['requests']` et `['sources']`.

- [ ] **Step 6 : Écrire les composants**, un par fichier, dans l'esprit de la maquette de la spec.
  - `App` : en-tête (titre « Requêtes captées », `LiveIndicator`, `SourceFilter`, `ClearButton`) puis `RequestList`.
  - `RequestList` lit `requestsQueryOptions` par `useQuery` et choisit par retours anticipés : en chargement rien, en erreur un encadré « La base du catcher ne répond pas. Lancez `docker compose up -d` dans `apps/http-catcher`, puis rechargez la page. », liste vide `EmptyState`, sinon les `RequestRow`.
  - `RequestRow` : heure locale `HH:mm:ss`, source, `label`, `summary`, `tags` (police à chasse fixe). Un `<details>` natif déplie `RequestDetail`.
  - `RequestDetail` : pour Matomo, un tableau des champs décodés (site, catégorie, action, nom, valeur, URL, titre, dimensions, contexte) ; pour toutes, le brut : méthode, chemin, paramètres un par ligne, en-têtes, corps, avec la mention « Corps coupé à 1 Mo » si `bodyTruncated`. Une valeur absente s'affiche `-`.
  - `SourceFilter` : `<select>` « Toutes les sources » puis les sources.
  - `ClearButton` : « Vider », confirme par `window.confirm` (« Supprimer les requêtes de la source ppg ? » ou « Supprimer toutes les requêtes captées ? »), désactivé pendant la mutation.
  - `LiveIndicator` : « En direct » ou « Déconnecté ».
  - `EmptyState` : « Aucune requête captée. Pointez l'URL du service vers `<origine>/in/<source>`, par exemple `NEXT_PUBLIC_MATOMO_URL=<origine>/in/ppg`, puis rechargez l'app. » avec `<origine>` lu dans `window.location.origin`.

- [ ] **Step 7 : Brancher `main.tsx`** sur `App`.

- [ ] **Step 8 : Vérifier.** `pnpm -F @pilote/http-catcher test` et `pnpm -F @pilote/http-catcher lint` verts.

- [ ] **Step 9 : Commit.** `feat(http-catcher): écran des requêtes captées en direct`

### Task 7 : Documentation, outillage et vérification à la main

**Files:**
- Create: `apps/http-catcher/README.md`
- Modify: `README.md`, `CLAUDE.md`, `scripts/deps-campagne/lib/oracle.mjs`, `apps/kpilote-admin/.slugignore`, `apps/kpilote-webapp/.slugignore`

- [ ] **Step 1 : `apps/http-catcher/README.md`.** Sections : à quoi sert le module ; lancer (`docker compose up -d` dans le dossier, puis `pnpm dev:http-catcher`, écran sur `https://http-catcher.localhost`) ; brancher pilote-ppg (les trois variables, tâche 8) ; brancher kpilote-webapp (les trois variables, tâche 9) ; capter un autre service (`…/in/<source>`, source en `a-z0-9-`) ; limites (local uniquement, pas de build, en-têtes sensibles masqués, corps coupé à 1 Mo, dimensions affichées par numéro). Une note : « Les deux émetteurs restent muets si le navigateur active Do Not Track. »

- [ ] **Step 2 : `README.md` racine.** Dans « kpilote en local », après le bloc de commandes, un paragraphe : `pnpm dev:http-catcher` lance un outil local qui capte les requêtes sortantes (Matomo en premier lieu), avec un lien vers son README.

- [ ] **Step 3 : `CLAUDE.md` racine.** Sous le paragraphe des deux familles, une ligne : `apps/http-catcher` est un outil de poste de développement, hors des deux familles ; il n'importe aucun paquet `@pilote/kpilote-*` ni code ppg, et rien ne l'importe.

- [ ] **Step 4 : Oracle des campagnes de dépendances.** Dans `scripts/deps-campagne/lib/oracle.mjs`, ajouter `'--filter', '@pilote/http-catcher'` à `FILTRES_CAMPAGNE`, `{ pkg: '@pilote/http-catcher' }` à `APPS_TYPEES`, et `'@pilote/http-catcher'` à `APPS_LINTEES` et `APPS_TESTEES`. Lancer `pnpm deps:campagne:test` : vert.

- [ ] **Step 5 : `.slugignore`.** Ajouter la ligne `apps/http-catcher` à ceux de kpilote-admin et kpilote-webapp, avant `apps/kpilote-api`.

- [ ] **Step 6 : Vérification à la main.** Demander au développeur de lancer le conteneur (`docker compose up -d` dans `apps/http-catcher`). Puis lancer `pnpm dev:http-catcher` en arrière-plan et vérifier par `curl` (avec `-k` si le certificat local n'est pas reconnu par curl) :

```bash
curl -sk -o /dev/null -w '%{http_code}\n' -X POST 'https://http-catcher.localhost/in/essai/matomo.php?idsite=1&rec=1&e_c=essai&e_a=clic&e_n=bouton%3Fzone%3Dentete&dimension2=dev'
# 204
curl -sk 'https://http-catcher.localhost/api/requests?source=essai'
# un tableau d'une vue : decoded.kind "matomo-event", name "bouton", context [{zone, entete}], dimensions [{2, dev}]
curl -sk -o /dev/null -w '%{http_code}\n' -X POST 'https://http-catcher.localhost/in/essai/app.js'
# 204 (le chemin en .js arrive bien à Hono)
curl -sk -o /dev/null -w '%{http_code}\n' -X DELETE 'https://http-catcher.localhost/api/requests?source=essai'
# 204
```

  Si le conteneur n'est pas lancé, le premier `curl` rend `500` : le signaler et attendre, ne pas le contourner. Arrêter le serveur de dev à la fin.

- [ ] **Step 7 : Lint puis commit.** `docs(http-catcher): mode d'emploi et inscription à l'outillage du dépôt`

---

## Branche 2 : `feat/ppg-csp-dev-matomo` (depuis `feat/http-catcher`)

### Task 8 : La CSP de dev de ppg suit l'URL Matomo configurée

**Files:**
- Create: `apps/pilote-ppg/src/server/framework/csp/matomoOrigin.ts`
- Test: `apps/pilote-ppg/src/server/framework/csp/__tests__/matomoOrigin.unit.test.ts`
- Modify: `apps/pilote-ppg/src/proxy.ts` (branche `isDev` seulement), `apps/pilote-ppg/.env.example`

**Interfaces:**
- Produces: `matomoOriginOf(rawUrl: string | undefined): string | undefined`

- [ ] **Step 1 : Créer la branche.** `git switch -c feat/ppg-csp-dev-matomo`

- [ ] **Step 2 : Écrire le test** (style ppg : guillemets doubles, points-virgules, commentaires given/when/then).
  - `rend l'origine d'une URL Matomo` : `"https://http-catcher.localhost/in/ppg"` donne `"https://http-catcher.localhost"`.
  - `rend undefined pour une valeur qui n'est pas une URL` : `it.each(["TBD", "", "stats.beta.gouv.fr"])` donne `undefined`.
  - `rend undefined sans valeur` : `undefined` donne `undefined`.
  - `rend undefined pour un autre protocole que http ou https` : `"javascript:alert(1)"` donne `undefined`.

- [ ] **Step 3 : Lancer, le test échoue.** `pnpm -F @pilote/ppg exec vitest run --project server-unit src/server/framework/csp`. Vérifier que le fichier est bien ramassé par ce projet ; sinon le déplacer là où `crossOriginRequest.unit.test.ts` l'est.

- [ ] **Step 4 : Écrire `matomoOriginOf`** (`URL.canParse`, protocole `http:` ou `https:`).

- [ ] **Step 5 : Modifier `proxy.ts`.** Dans la branche `isDev` uniquement, `connect-src` devient `https://stats.beta.gouv.fr/ <origine> 'self' ws: wss:`, l'origine venant de `matomoOriginOf(process.env.NEXT_PUBLIC_MATOMO_URL)` et étant omise quand elle vaut `undefined`. La CSP de production ne change pas d'un caractère : le vérifier par `git diff`.

- [ ] **Step 6 : `.env.example`.** Au-dessus des variables Matomo, un commentaire : pour recetter le tracking en local avec `apps/http-catcher`, mettre `NEXT_PUBLIC_MATOMO_URL=https://http-catcher.localhost/in/ppg`, un `NEXT_PUBLIC_MATOMO_SITE_ID` quelconque et `NEXT_PUBLIC_RECORD_ANALYTICS=true`.

- [ ] **Step 7 : Vérifier.** Le test passe ; `pnpm -C apps/pilote-ppg lint` vert.

- [ ] **Step 8 : Commit.** `feat(ppg): la CSP de développement autorise l'URL Matomo configurée`

---

## Branche 3 : `feat/kpilote-webapp-analytics-localhost` (depuis `feat/ppg-csp-dev-matomo`)

### Task 9 : kpilote-webapp émet en dev vers un hôte local

**Files:**
- Create: `apps/kpilote-webapp/src/lib/url.ts`
- Test: `apps/kpilote-webapp/src/lib/url.test.ts`
- Modify: `apps/kpilote-webapp/src/analytics/tracker.ts`, `apps/kpilote-webapp/.env.example`, `apps/kpilote-webapp/README.md` (ligne des variables analytics), `docs/architecture/decisions/0001-analytics-matomo-kpilote.md` (tableau des conditions d'extinction)

**Interfaces:**
- Produces: `isLocalhostUrl(url: string): boolean`

- [ ] **Step 1 : Créer la branche.** `git switch -c feat/kpilote-webapp-analytics-localhost`

- [ ] **Step 2 : Chercher un équivalent** de `isLocalhostUrl` dans `packages/kpilote-shared/src` et `apps/kpilote-webapp/src/lib` (`grep -rn "localhost" …`). S'il existe, l'utiliser et sauter les étapes 3 à 5.

- [ ] **Step 3 : Écrire le test.**
  - `reconnaît un hôte localhost` : `it.each(['https://http-catcher.localhost/in/kpilote', 'http://localhost:4800', 'https://a.b.localhost'])` donne `true`.
  - `refuse un hôte distant` : `it.each(['https://stats.beta.gouv.fr', 'https://localhost.example.com', 'https://monlocalhost'])` donne `false`.
  - `refuse une valeur qui n'est pas une URL` : `'TBD'` donne `false`.

- [ ] **Step 4 : Lancer, le test échoue.** `pnpm -F @pilote/kpilote-webapp test src/lib/url.test.ts`

- [ ] **Step 5 : Écrire `isLocalhostUrl`** : `URL.canParse`, puis hôte égal à `localhost` ou finissant par `.localhost`.

- [ ] **Step 6 : Modifier `tracker.ts`.** Deux booléens nommés, sans mélanger `&&` et `||` :

```ts
const targetsLocalhost = env.matomoUrl !== undefined && isLocalhostUrl(env.matomoUrl)
// Un poste de développement n'émet que vers un catcher local : un .env de recette copié
// en local pointe vers le vrai Matomo et reste muet (ADR 0001, condition 3).
const canEmitFromThisBuild = import.meta.env.PROD || targetsLocalhost
```

  `enabled: canEmitFromThisBuild && env.analyticsEnabled`. Dans `describeInactive`, le cas `'disabled'` rend « VITE_ANALYTICS_ENABLED n'est pas à true » quand `canEmitFromThisBuild` est vrai, sinon « build de développement, et VITE_MATOMO_URL ne pointe pas sur un hôte localhost ».

- [ ] **Step 7 : Documentation.**
  - ADR 0001, ligne « Le build n'est pas un build de production » : la condition devient « Le build n'est pas un build de production, sauf si `VITE_MATOMO_URL` pointe sur un hôte `localhost` », et la colonne de droite gagne une phrase : l'exception sert à recetter le tracking en local avec `apps/http-catcher`, et ne s'applique pas à un `.env` de recette copié en local, qui pointe vers le vrai Matomo.
  - `apps/kpilote-webapp/README.md`, ligne des variables analytics : « actif en build de prod, ou en dev vers un hôte localhost, sans Do Not Track ».
  - `.env.example` : compléter le commentaire d'en-tête des variables Matomo avec le cas local (`VITE_MATOMO_URL=https://http-catcher.localhost/in/kpilote`, un `VITE_MATOMO_SITE_ID` quelconque, `VITE_ANALYTICS_ENABLED=true`).

- [ ] **Step 8 : Vérifier.** `pnpm -F @pilote/kpilote-webapp test` et `pnpm -F @pilote/kpilote-webapp lint` verts.

- [ ] **Step 9 : Commit.** `feat(kpilote-webapp): émission analytics en développement vers un hôte local`

---

### Task 10 : Pousser et ouvrir les PR

- [ ] **Step 1 : Relire** le diff de chaque branche contre sa base (`git diff dev...feat/http-catcher`, etc.) et vérifier qu'aucun texte partagé ne cite un outil d'assistance.
- [ ] **Step 2 : Pousser les trois branches** et ouvrir trois PR empilées (base `dev`, puis `feat/http-catcher`, puis `feat/ppg-csp-dev-matomo`). Titres : ceux des commits principaux. Corps en français : ce que fait la PR, comment la recetter (URL exacte et action à faire), ce qui est hors périmètre.
- [ ] **Step 3 : Donner au développeur** le parcours de recette : conteneur, `pnpm dev:http-catcher`, variables d'environnement de chaque app, URL de l'écran.
