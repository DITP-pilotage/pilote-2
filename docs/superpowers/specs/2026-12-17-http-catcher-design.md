# http-catcher : capter en local les requêtes sortantes (POC)

Date : 2026-12-17

## Intention

Recetter le plan de taggage Matomo prend aujourd'hui 24 h par essai : `stats.beta.gouv.fr`
n'affiche les envois qu'après son archivage quotidien. On fait un test, on attend le lendemain
pour savoir s'il était bon.

`http-catcher` est un module du monorepo, destiné au poste de développement uniquement, qui
reçoit les requêtes à la place du service externe, les enregistre dans un Postgres à lui et les
affiche en direct. On clique dans l'app, on voit l'envoi une seconde plus tard, décodé.

Le besoin de départ est Matomo. Le module est pourtant un attrape-tout : il enregistre n'importe
quelle requête HTTP qu'on lui adresse, et sait en plus lire celles de Matomo. Il pourra servir à
d'autres services externes (Brevo, par exemple) sans être réécrit.

## Buts

- Voir en direct, en local, chaque envoi Matomo de pilote-ppg et de kpilote-webapp, décodé :
  page vue ou événement, catégorie, action, nom, valeur, URL, dimensions.
- Qu'aucune requête ne parte vers le vrai Matomo pendant ces essais.
- Garder l'historique des requêtes captées entre deux redémarrages (Postgres dédié).
- Pouvoir capter une requête quelconque, affichée brute, sans rien coder de plus.

## Hors périmètre du POC

- Afficher le **nom** des dimensions Matomo. Le POC affiche leur numéro (`dim 3`). Les deux apps
  exposent la correspondance dans deux formats différents (REST côté kpilote-api, tRPC côté ppg) ;
  on verra si le POC est gardé.
- Intercepter des requêtes sans reconfigurer leur URL (proxy HTTP, mitm).
- Rejouer ou relayer une requête captée vers le vrai service.
- Le tracking groupé de Matomo (`requests` en JSON) : aucun de nos émetteurs ne l'utilise.
- Brancher un émetteur côté serveur (Brevo, Albert). Le module le permet, on ne configure rien.
- Un job de CI pour le module, des tests E2E, des tests de composants React.
- Authentification, déploiement, purge automatique.

## Ce qui serait un échec

- Une requête d'essai local qui atteint `stats.beta.gouv.fr`.
- Un changement de comportement en production : la CSP de production de ppg et le garde-fou
  « build de production » de kpilote-webapp gardent leur effet hors du poste de développement.
- Un import de `@pilote/kpilote-*` ou de code ppg dans le module, ou l'inverse. Le module est une
  troisième chose, indépendante des deux familles.
- Un module qu'on peut déployer ou exposer hors de `localhost`.

## Approches envisagées

**Pour capter.** Un proxy d'interception a été écarté : ppg et kpilote-webapp envoient leurs
requêtes vers `${MATOMO_URL}/matomo.php`, et cette URL est une variable d'environnement. Pointer
la variable vers le module suffit. Un outil tout fait (webhook-tester en Docker) a été écarté
aussi : ni lecture Matomo, ni Postgres.

**Pour le périmètre.** A : un faux `/matomo.php` dédié à Matomo. B : un attrape-tout qui
enregistre toute requête et décode en plus celles de Matomo. **B retenu** : le surcoût est quasi
nul et l'outil resservira.

**Pour le socle.** 1 : Hono seul, page rendue par le serveur et lignes poussées en HTML par SSE ;
peu de fichiers, interface rustique. 2 : Hono et SPA React/Vite, comme kpilote-admin ; plus
d'échafaudage, interface confortable à faire évoluer. **2 retenu.**

## Conception

### Emplacement et lancement

- Dossier `apps/http-catcher`, paquet `@pilote/http-catcher`.
- Servi en HTTPS par portless sous `https://http-catcher.localhost`, comme les autres apps. Les
  pages de ppg et de kpilote sont en HTTPS : un `http://localhost:<port>` nu risquerait d'être
  bloqué en contenu mixte.
- Script `dev` : `portless http-catcher vite`. Raccourci à la racine : `dev:http-catcher`.
- **Pas de script `build`, `start` ni `deploy:*`.** Le module ne tourne que par le serveur de
  dev de Vite, avec `@hono/vite-dev-server` qui délègue à Hono. C'est ce qui le rend
  indéployable : il n'existe pas d'artefact à déployer.
- Scripts `lint` (oxlint type-aware, `tsc`, `prettier --check`) et `test` (Vitest), avec les
  mêmes configurations oxlint et prettier que kpilote-admin, recopiées.

### Dépendances

Uniquement des paquets déjà présents dans le lockfile, aux versions déjà installées (le dépôt
refuse les versions publiées depuis moins de deux semaines) : `hono`, `@hono/vite-dev-server`,
`vite`, `react`, `react-dom`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`,
`@tanstack/react-query`, `pg`, `@types/pg`, `zod`, `portless`, `oxlint`, `oxlint-tsgolint`
(requis par `--type-aware`), `prettier`, `vitest`, `typescript`, `@types/node`, `@types/react`,
`@types/react-dom`.

Aucun import de `@pilote/kpilote-ui` ni de `@pilote/kpilote-shared` : le module porte ses
quelques composants. Les conventions de `.claude/rules/kpilote-common.md` et `kpilote-react.md`
s'appliquent par analogie (technique en anglais, exports nommés, paramètres en objet nommé, pas
de `as never` ni `as unknown`, un composant par fichier, textes affichés en français).

### Stockage

- `apps/http-catcher/docker-compose.yml` : un service `postgres:17.9-alpine`, conteneur
  `pilote_http_catcher_postgres`, port `${POSTGRES_PORT:-5436}` (5432 à 5435, 7433 et 7474 sont
  pris par ppg et kpilote-api), publié sur `127.0.0.1` seulement, volume nommé.
- Le conteneur est lancé à la main par le développeur (`docker compose up -d`) : aucun script
  du module ne le démarre.
- `HTTP_CATCHER_DATABASE_URL` lue dans `.env` (validée par zod), avec `.env.example` qui donne
  la valeur locale par défaut. Le nom est propre au module : `DATABASE_URL` est lue par ppg et
  kpilote-api, et un export resté dans le shell enverrait le catcher écrire dans leur base.
- Accès par `pg` (un `Pool`), sans Prisma : une seule table, pas de migrations. Le schéma est
  appliqué par un `CREATE TABLE IF NOT EXISTS` idempotent, une fois, avant le premier accès.
- Table `captured_request` :

  | Colonne | Type | Rôle |
  | --- | --- | --- |
  | `id` | `bigint` identité | ordre d'arrivée |
  | `received_at` | `timestamptz`, défaut `now()` | horodatage |
  | `source` | `text` | premier segment après `/in/` |
  | `method` | `text` | méthode HTTP |
  | `path` | `text` | chemin après `/in/<source>` (`/matomo.php`) |
  | `query_string` | `text` | paramètres bruts, sans le `?` |
  | `headers` | `jsonb` | en-têtes, valeurs sensibles masquées |
  | `body` | `text` nul | corps décodé en texte |
  | `body_truncated` | `boolean` | corps coupé à la limite |

  Index sur `(source, id desc)`.
- Le corps est lu comme du texte et coupé à 1 Mo.
- Les valeurs des en-têtes `authorization`, `cookie`, `proxy-authorization` et de tout en-tête
  dont le nom contient `key`, `token` ou `secret` sont remplacées par `***` avant l'écriture :
  un émetteur serveur enverrait sa clé d'API, elle n'a rien à faire dans une base de dev.

Le décodage Matomo n'est pas stocké : il est calculé à la lecture, pour que le lecteur évolue
sans migrer les lignes.

### Réception

- `ALL /in/:source` et `ALL /in/:source/*` enregistrent la requête puis répondent `204`.
- `source` : `^[a-z0-9-]+$`. Sinon `404`, rien n'est enregistré.
- CORS géré par Hono (le CORS de Vite est coupé) : l'origine est renvoyée telle quelle avec
  `Access-Control-Allow-Credentials: true`. Une pré-requête `OPTIONS` (en-tête
  `Access-Control-Request-Method` présent) reçoit `204` avec les méthodes et en-têtes demandés,
  et **n'est pas enregistrée**. Un `OPTIONS` sans cet en-tête est une requête comme une autre.
- Ce CORS ouvert ne vaut que pour `/in/*`. `/api/*` n'envoie aucun en-tête CORS : sinon
  n'importe quel site ouvert dans le navigateur pourrait lire ou vider les captures.
- Le serveur de dev de Vite ne doit garder pour lui aucun chemin sous `/in/` ni sous `/api/`,
  quelle que soit l'extension : un `/in/ppg/quelquechose.js` va à Hono. La liste d'exclusion de
  kpilote-admin (qui réserve les `.js`, `.png`…) ne se recopie donc pas telle quelle.
- Si l'écriture en base échoue, la réponse est `500` avec un message en français et l'erreur est
  journalisée : un catcher qui avale ses pannes ferait croire que rien n'est parti.

### Lecture Matomo

Une fonction pure `decodeRequest` transforme une requête captée en l'une de ces trois formes :

- `matomo-event` : `siteId`, `category` (`e_c`), `action` (`e_a`), `name` (`e_n`), `value`
  (`e_v`), `url`, `pageTitle` (`action_name`), `dimensions`, `context`.
- `matomo-page-view` : `siteId`, `url`, `pageTitle`, `dimensions`, `context`.
- `raw` : tout le reste.

Règles :

- Une requête est Matomo si son chemin finit par `/matomo.php` ou `/piwik.php` et qu'elle porte
  `rec=1`. C'est un événement si `e_c` et `e_a` sont présents, sinon une page vue.
- Les paramètres sont lus dans la query string, puis dans le corps s'il est en
  `application/x-www-form-urlencoded` (nos émetteurs mettent tout dans la query string, le
  tracker officiel utilise le corps).
- `dimensions` : chaque `dimensionN` devient une entrée `{ slot: N, value }`, triée par numéro.
- `context` : nos deux émetteurs replient les clés sans dimension en suffixe, sous la forme
  `nom?cle=valeur&cle2=valeur2`, dans `e_n` pour un événement et dans `url` pour une page vue
  kpilote. Le lecteur sépare ce suffixe du `e_n` (le `name` affiché est la partie avant le `?`).
  Pour une page vue, l'URL reste affichée entière : son `?` peut être une vraie query string.

Le type du résultat vit dans un dossier partagé entre le serveur et le client du module.

### API de l'écran

- `GET /api/requests?source=<source>&limit=<n>` : les requêtes les plus récentes d'abord,
  chacune avec son décodage. `limit` vaut 200 par défaut, 500 au plus.
- `GET /api/sources` : les sources connues, triées.
- `DELETE /api/requests?source=<source>` : vide une source, ou tout si `source` est absent.
- `GET /api/requests/stream` : SSE. Chaque requête enregistrée est émise, décodée, à tous les
  abonnés, par un émetteur en mémoire du processus (un seul processus, pas de `LISTEN/NOTIFY`).

Les réponses sont validées côté client par les schémas zod du dossier partagé.

### Écran

Une seule page, sans routeur. Textes en français, thème clair.

```
Requêtes captées                    ● en direct     [source : toutes ▾]  [Vider]
14:02:11  ppg      Matomo · événement   assistant_ia / ouvrir / bouton_flottant    dim 1=dev  dim 4=DITP
14:02:09  ppg      Matomo · page vue    « Accueil »  /accueil                      dim 1=dev
14:01:57  kpilote  Matomo · événement   indicateur / open / indicateur.open        entity_id=IND-506
14:01:40  brevo    POST /v3/smtp/email
```

- La liste charge l'historique par TanStack Query, puis chaque requête reçue par SSE est ajoutée
  en tête du cache. Au-delà de 500 lignes en mémoire, les plus anciennes sortent de l'écran (pas
  de la base).
- Le filtre par source est porté par l'URL (`?source=ppg`) et s'applique aussi aux lignes
  reçues en direct.
- Un témoin indique si le flux est ouvert (« en direct ») ou coupé (« déconnecté »).
  `EventSource` se reconnecte seul ; à la reconnexion, la liste est rechargée.
- Cliquer une ligne déplie son détail : les champs décodés en tableau (pour Matomo), puis le
  brut (méthode, chemin, paramètres un par ligne, en-têtes, corps).
- « Vider » supprime la source filtrée, ou tout, après confirmation.
- Liste vide : une phrase qui rappelle l'URL à mettre dans la variable d'environnement de l'app.

### Retouches dans les apps

Chacune est nécessaire pour que l'app accepte de parler au module en local, et aucune ne change
la production.

**pilote-ppg.** La CSP met `https://stats.beta.gouv.fr/` en dur dans `connect-src`
(`apps/pilote-ppg/src/proxy.ts`). Dans la branche `isDev` seulement, on y ajoute l'origine de
`NEXT_PUBLIC_MATOMO_URL` quand elle est renseignée. La CSP de production n'est pas touchée.
L'origine est lue de façon tolérante : `.env.example` porte `NEXT_PUBLIC_MATOMO_URL=TBD`, et un
`new URL()` nu lèverait à chaque requête chez qui a copié ce fichier. Une valeur qui n'est pas
une URL est ignorée.
Pour recetter : `NEXT_PUBLIC_MATOMO_URL=https://http-catcher.localhost/in/ppg`, un
`NEXT_PUBLIC_MATOMO_SITE_ID` quelconque et `NEXT_PUBLIC_RECORD_ANALYTICS=true` dans le `.env`
local. `.env.example` le documente en commentaire.

**kpilote-webapp.** Le tracker n'émet que sur un build de production
(`apps/kpilote-webapp/src/analytics/tracker.ts`). On garde ce garde-fou et on lui ajoute une
exception : il est levé quand l'hôte de `VITE_MATOMO_URL` est `localhost` ou finit par
`.localhost`. Un `.env` de recette copié en local pointe vers `stats.beta.gouv.fr` et reste donc
muet, ce que l'ADR voulait protéger. Le test d'hôte est une fonction pure testée, le message
`[analytics] inactif` reste exact, et `docs/architecture/decisions/0001-analytics-matomo-kpilote.md`
(tableau des conditions d'extinction) est mis à jour dans la même PR. Pour recetter :
`VITE_MATOMO_URL=https://http-catcher.localhost/in/kpilote`, un `VITE_MATOMO_SITE_ID`
quelconque et `VITE_ANALYTICS_ENABLED=true`. La CSP de kpilote-webapp suit déjà
`VITE_MATOMO_URL`. `.env.example` le documente en commentaire.

### Documentation

- `apps/http-catcher/README.md` : à quoi sert le module, comment le lancer (Docker puis `dev`),
  comment y brancher ppg et kpilote-webapp, comment capter un autre service. Il rappelle que
  les deux émetteurs restent muets si le navigateur active Do Not Track : sans cette ligne, la
  recette croirait à une panne.
- `README.md` racine : une ligne dans la section des apps locales.
- `CLAUDE.md` racine : une ligne qui dit que `http-catcher` est un outil local, hors des deux
  familles, qui n'importe ni n'est importé par aucune.

### Outillage du dépôt

Le module n'a pas de job de CI, mais il ne reste pas hors de l'outillage transverse :

- **Campagnes de dépendances.** `@pilote/http-catcher` est ajouté aux listes de
  `scripts/deps-campagne/lib/oracle.mjs` (`FILTRES_CAMPAGNE`, `APPS_TYPEES`, `APPS_LINTEES`,
  `APPS_TESTEES`). Sans cela ses versions se figeraient, le lockfile porterait deux versions de
  `vite`, `hono` ou `zod` dès la campagne suivante, et `pnpm audit` remonterait des avis sur un
  module que personne ne monte. L'oracle devient aussi le seul endroit où son lint et ses tests
  tournent automatiquement.
- **Slugs de déploiement.** `apps/http-catcher` est ajouté aux `.slugignore` de kpilote-admin
  et de kpilote-webapp, qui listent déjà les apps sœurs à exclure. Celui de kpilote-api exclut
  tout `apps`, celui de ppg ne liste pas les apps kpilote : ils ne changent pas.

### Tests

- `decodeRequest` : tests unitaires (événement, page vue, contexte replié, dimensions, corps
  `x-www-form-urlencoded`, requête non Matomo).
- Masquage des en-têtes sensibles : tests unitaires.
- Routes Hono (réception, pré-requête CORS non enregistrée, source invalide, lecture, vidage) :
  testées par `app.request` avec un dépôt en mémoire. Les routes reçoivent donc leur dépôt par
  injection ; l'implémentation `pg` n'a pas de test dans le POC.
- Test d'hôte local de kpilote-webapp : test unitaire.
- Pas de test de composant React.

### Découpage en PR

Trois PR, empilées pour que la branche du haut permette la recette en local, mais lisibles
chacune seule : le module, avec son inscription à l'oracle et aux
`.slugignore` (`feat(http-catcher)`), la CSP de dev de ppg
(`feat(ppg)`), le garde-fou de kpilote-webapp et son ADR (`feat(kpilote-webapp)`). Le module est
utilisable seul (une requête `curl` suffit à le voir fonctionner) ; les deux autres le rendent
utile à la recette.

## Laissé à qui construit

- Le découpage en fichiers du serveur et du client, et le nom des composants.
- L'apparence précise de l'écran, dans l'esprit de la maquette texte ci-dessus.
- La forme exacte du dépôt (interface, fonctions) et du flux SSE.
- Le port de dev derrière portless.
