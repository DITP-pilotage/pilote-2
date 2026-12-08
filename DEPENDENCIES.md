# Gestion des dépendances

Ce document centralise les décisions prises autour des dépendances : pins, overrides, packages à surveiller, et procédure pour une campagne d'upgrade. À maintenir à chaque itération.

Le monorepo contient **6 apps** (le doc en annonçait 3 jusqu'au 2026-07-17 ; l'app oubliée, `pilote-ppg-auth`, est précisément celle qui portait un `hono` vulnérable non détecté) :
- `@pilote/ppg` (`apps/pilote-ppg`) : app Next.js historique (PILOTE)
- `@pilote/kpilote-api` (`apps/kpilote-api`) : backend Hono (kpilote)
- `@pilote/kpilote-webapp` (`apps/kpilote-webapp`) : webapp (kpilote)
- `@pilote/kpilote-admin` (`apps/kpilote-admin`) : back-office (kpilote) — **3 fichiers de test** (`src/components/centre-aide/{arbre,arbreDnd}.test.ts`, `extensions/miseEnTitre.test.ts`). Ce document et l'outil de campagne ont longtemps affirmé « aucun test » : c'était faux, corrigé le 2026-08-25.
- `pilote-ppg-auth` (`apps/pilote-ppg-auth`) : proxy auth/ACME — **dans le périmètre de `pnpm deps:campagne` depuis le 2026-09-10**
- `apps/pilote-ppg-data-management` : modèles dbt (SQL, pas de deps npm)

Plus les packages partagés `packages/kpilote-shared`, `packages/kpilote-ui` et `packages/kpilote-acme` (routes du challenge ACME, `hono` et `zod` en `peerDependencies`).

> **~~`pilote-ppg-auth` n'est bumpé par personne.~~ Corrigé le 2026-09-10.** Il était hors du filtre kpilote de l'outil de campagne, et personne ne le mettait à jour à la main. C'est ainsi qu'il s'est retrouvé sur `hono@4.12.18` (9 advisories, dont une HIGH) pendant que les apps kpilote flottaient jusqu'à 4.12.27. Le périmètre de l'outil couvre désormais **les 7 workspaces npm**.

Toutes les décisions ci-dessous s'appliquent au monorepo (root `package.json` pour les overrides ; pins et deps directes dans chaque app).

## Gestionnaire de paquets

Depuis avril 2026, le projet utilise **pnpm 10** (lockfile : `pnpm-lock.yaml`).

- Version pinnée via `"packageManager": "pnpm@10.x.y"` dans `package.json`.
- Config pnpm dans `.npmrc` : `node-linker=isolated` (phantom deps détectées), `auto-install-peers=true`, `strict-peer-dependencies=false`.
- Liste des build scripts approuvés explicitement via `pnpm.onlyBuiltDependencies` dans `package.json` (Prisma, sharp, esbuild, tailwind oxide, tree-sitter, unrs-resolver). pnpm 10 ignore par défaut tous les postinstall — tout ajout d'une dep avec build natif nécessite de l'ajouter à cette liste.
- Installation initiale : `npm install -g pnpm@10` puis `pnpm install`.

## Principes

- **Préférer un `^` large** (semver mineur/patch) pour laisser `pnpm update` faire son travail entre deux campagnes.
- **Pinner à la version exacte** (pas de `^`) uniquement quand une version ultérieure est connue pour être cassée ou instable. Toujours documenter pourquoi dans ce fichier.
- **Overrides au minimum** : chaque override est une dette. À re-tester à chaque campagne (voir section dédiée).
- **Ne pas mélanger** bumps mineurs/sécu et majors dans une même PR. Un lot sécu "safe" rapide, puis un major par PR pour faciliter rollback et revue.
- **Une dépendance présente des deux côtés monte des deux côtés, dans le même lot.** Depuis que
  `pilote-ppg` est sur oxlint et TypeScript 7 comme les apps kpilote (2026-09-16), les deux moitiés
  du monorepo partagent le même outillage : `typescript`, `oxlint`, `oxlint-tsgolint`, `prisma`,
  `vitest`, `prettier`, `react`. Les faire diverger recrée exactement la situation qu'on vient de
  résorber — un `pnpm-lock.yaml` partagé où deux versions du même paquet cohabitent, et des règles
  de lint qui ne jugent pas le même code de la même façon.
  Concrètement : avant de bumper un paquet dans une app, vérifier `pnpm why <paquet>` sur les
  autres workspaces, et monter tout le monde ensemble. Si un workspace ne peut pas suivre,
  **documenter pourquoi ici** plutôt que de laisser l'écart s'installer silencieusement.

## `engines` Node

```json
"engines": { "node": "24.22.1" }
```

Tous les environnements (dev, CI, prod) tournent sur Node 24.22.1. Pas de fallback 18/20.

**Passé de 24.20.0 à 24.22.1 le 2026-10-22** (release de sécurité du 2026-10-21 : 10 CVE dont
CVE-2026-111497, écriture hors limites dans le décodeur Brotli, High).

**Passé de 24.9.0 à 24.20.0 le 2026-09-10.** Le pin reste **exact**, conformément à la convention
existante — avec pour contrepartie qu'un poste sur un autre patch de la ligne 24 déclenche le
warning `Unsupported engine` de pnpm. Ce n'est pas cosmétique : en mode récursif ce warning se mêle
à la sortie de `pnpm outdated -r --format json` et **fait échouer le parse**, ce qui a fait planter
le moteur de campagne au premier appel le 2026-09-10. Un range (`^24.20.0`) supprimerait la classe
entière de problème, au prix d'un environnement moins strictement reproductible — arbitrage non
tranché.

**Ce bump débloque `jsdom` 30**, écarté par la campagne du 2026-08-25 au seul motif que ses
`engines` exigent `^22.22.2 || ^24.15.0 || >=26` alors que le projet était pinné sous 24.15.0.

Il permet aussi, comme le pin précédent, ESLint 10 (qui requiert Node ≥ 20.19).

### Endroits qui déclarent la version — inventaire au 2026-09-10

| Où | Fichiers |
|---|---|
| `engines.node` | racine + les 5 apps (`kpilote-api`, `kpilote-admin`, `kpilote-webapp`, `pilote-ppg`, `pilote-ppg-auth`) — les deux `packages/kpilote-*` n'en déclarent pas |
| `.nvmrc` | `kpilote-api`, `kpilote-admin`, `kpilote-webapp` uniquement — **`pilote-ppg` et `pilote-ppg-auth` n'en ont pas** |
| CI | `testAndLint.yml` via `NODE_VERSION` ; `e2e.yml` lit `node-version-file: package.json` et suit donc tout seul |
| Docs | ce fichier et `README.md` |
| Prod | le buildpack Scalingo lit `engines.node` — rien à changer séparément |

> 🔴 **Angle mort : les Dockerfiles de `pilote-ppg` sont restés en Node 18.**
> `apps/pilote-ppg/docker/Dockerfile.webapp.prod:1` et `Dockerfile.webapp.dev:1` déclarent
> `ARG NODE_VERSION=18.20.2`. Ils avaient été « laissés en l'état » lors de la migration npm→pnpm
> d'avril 2026, et personne n'y est revenu depuis. L'écart avec les `engines` déclarés est donc de
> **six majeures**, pas d'un patch. Non traité par le bump du 2026-09-10 : changer une image de base
> de production demande son propre test, pas un sed.

## Pins exacts (sans `^`)

| Package | Version | Raison | Revue |
|---|---|---|---|
| `@keycloak/keycloak-admin-client` | `26.8.2` | Raison d'origine dépassée (le pin est au-delà de la 26.6.0) : pin à réévaluer. Pour mémoire : la 26.6.0 a un `prepare` script cassé qui appelle `pnpm wireit`. À re-tester maintenant qu'on est sur pnpm (le blocage d'origine venait de `npm install`). | Check `pnpm outdated` à chaque campagne |
| `@tiptap/*` (core, extensions, react, pm, starter-kit, etc.) | `3.35.0` | Les packages `@tiptap/*` **doivent tous être à la même version** au runtime sinon l'éditeur plante (multiple `@tiptap/core` instances). On pin à l'exact pour éviter qu'un seul paquet dérive. | Bumper tout le bloc ensemble |
| `evalite` (ppg, devDep) | `1.0.0-beta.16` | Outillage local des evals d'Albert. Seule version qui fournit `trialCount`, `evalite.each()` et les scorers : la `0.19.0` (`latest`) n'en a aucun. Les deux sont figées depuis le 2026-02-20. `better-sqlite3` est en `^13` alors que sa peer demande `^11` : la v11 n'a pas de binaire précompilé pour Node 24. | À chaque campagne : `npm view evalite dist-tags`. Passer en `^1` dès la 1.0 stable, et réaligner `better-sqlite3` sur sa peer. Le 2026-11-16, le moteur l'a « bumpé » en `0.19.0`, une rétrogradation classée major : il écarte désormais toute cible inférieure à la version courante (`retrogradationsEcartees`) |
| `fast-xml-parser` | `5.12.1` | Bumpé en mai 2026 pour CVEs. Pinné car la 5.7.1 introduit `@nodable/entities` v2.1.0 avec breaking changes sur les entités — on fige tant qu'on n'a pas vérifié l'impact. | À évaluer pour passer en `^5.7.3` |
| `@next/env`, `next-auth`, `convict*`, `dotenv`, `dotenv-expand`, `next-router-mock`, `jest-extended`, `sanitize-html`, `sass`, `swagger-ui-react`, `ws`, `zustand`, etc. | divers | Pins historiques par prudence. Chaque ligne pourrait être remplacée par `^` lors d'une campagne si on valide que le bump mineur est safe. | À réévaluer ponctuellement |

## Dépendances hors registre

**Interdites par défaut.** Une dépendance déclarée par URL de tarball, `git+…`, `github:…` ou
`file:` (hors `workspace:`) sort de **tous** les garde-fous du dépôt à la fois :

- **`pnpm outdated`** ne la voit pas : une version plus récente publiée en amont ne sera jamais
  signalée. Le paquet est figé sans que rien ne le dise — même piège qu'un pin de préversion.
- **`pnpm audit`** n'en dit rien de fiable : un audit à zéro ne vaut pas « sain » pour elle.
- **`minimumReleaseAge`** ne s'applique pas : la quarantaine supply-chain est contournée.
- Seul reste le hash `integrity` du lockfile : le contenu est figé, mais personne n'a jugé
  de sa fraîcheur.

On n'y recourt que lorsque **aucune version corrigée n'existe sur le registre** et que le
remplacement coûte plus qu'un correctif de sécurité. Chaque exception a sa ligne ci-dessous, avec
une condition de sortie et une date de revue. `pnpm deps:campagne` détecte ces specifiers dans
tous les `package.json` et **refuse de démarrer** si l'un d'eux n'a pas sa ligne ici (le nom du
paquet entre backticks en première colonne).

| Paquet | Specifier | Raison | Condition de sortie | Revue |
|---|---|---|---|---|
| `xlsx` (kpilote-webapp) | `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` | SheetJS a quitté npm ; `0.18.5` (dernière sur npm) porte 2 high (prototype pollution `<0.19.3`, ReDoS `<0.20.2`) sans `patched_versions`. Détail plus bas. | SheetJS republie sur npm, **ou** remplacement par `read-excel-file` + `papaparse` | À chaque campagne : vérifier sur <https://cdn.sheetjs.com/> si une version plus récente que `0.20.3` existe |

## Overrides

Définis dans `pnpm.overrides` du `package.json` racine. Tous ajoutés lors de la campagne sécu de mai 2026 pour corriger des CVEs dans des transitives profondes que les ranges parents ne pouvaient pas mettre à jour seuls.

**Verdicts du 2026-07-17**, établis mécaniquement par `pnpm deps:campagne` (retrait de l'override → install → **re-résolution forcée** → observation) puis croisés avec les conditions de sortie. *Porteur* = le retirer change la résolution. *Inerte* = il ne retient plus rien.

| Override | Verdict | Cible CVE | Condition de sortie (corrigée) | Action |
|---|---|---|---|---|
| `effect@>=3 <4: >=3.22.1 <4` (ajouté le 2026-11-24) | **PORTEUR** — 3.20.0 sans lui | GHSA-7589-6fvf-x4pw (**high**, ReDoS dans `Schema.TemplateLiteral`, `<=3.22.0`) | `@prisma/config` relève son pin exact `effect: 3.20.0` : `npm view @prisma/config dependencies.effect`. Fait dans la 7.11.0-dev.4, pas encore dans une stable (7.10.1 au 2026-11-24) | **GARDER** jusque-là |
| `cross-spawn@>=7 <8: 7.1.1` (ajouté le 2026-12-07) | **PORTEUR** par construction : c'est un **pin exact**, pas un plancher | GHSA-ghv9-86vm-4v8m (**critique**), GHSA-m6qr-m48x-3xhh et GHSA-w3gc-668g-rf8f (**high**) : injection de commande ou d'arguments **sous Windows**. Correctif en 7.1.1 | **Double, et datée.** La 7.1.1 (publiée le 2026-11-28) est installée par exception à la quarantaine : exclusion `cross-spawn` dans `minimumReleaseAgeExclude`, `# expire: 2026-12-12`. Le pin exact existe pour que cette exclusion par nom ne laisse passer que la 7.1.1. Les parents (`foreground-child`, `@ai-sdk/mcp`) déclarent `^7.0.6` : une fois la 7.1.1 mûre, rien n'empêche la résolution de la prendre seule | **À partir du 2026-12-12** : retirer l'exclusion, repasser en plancher `>=7.1.1 <8`, puis supprimer l'override dès que le banc d'essai le dit inerte. `pnpm deps:quarantaine` signale l'exclusion comme retirable |
| `sharp: 0.35.6` (plancher `>=0.35.5 <0.36` passé en pin exact le 2026-12-08) | **PORTEUR** par construction : c'est un **pin exact**, lié à une exclusion de quarantaine | `next` 16.5.0 déclare `sharp: ^0.35.6` en dépendance optionnelle ; le plancher précédent réécrivait ce range et laissait le lockfile en 0.35.5, sous le plancher de `next`. Aucun avis ne vise la 0.35.5 : c'est un alignement, pas un correctif de sécurité | **Datée.** La 0.35.6 et ses binaires `@img/*` (publiés le 2026-11-28) sont installés par exception à la quarantaine : exclusions `sharp` et `@img/*` dans `minimumReleaseAgeExclude`, `# expire: 2026-12-12`. Le pin exact existe pour que ces exclusions ne laissent passer que la 0.35.6, qui déclare ses binaires en versions exactes | **À partir du 2026-12-12** : retirer les deux exclusions et repasser en plancher `>=0.35.6 <0.36` |
| `@hono/vite-dev-server>minimatch: 11.0.10` et `minimatch@>=11 <12: 11.0.10` (premier ajouté le 2026-11-24, relevé le 2026-12-07 ; les deux en **pin exact** depuis le 2026-12-08) | **PORTEUR** — 9.0.9 sans lui | GHSA-g3hv-75wg-m249 (moderate, `<11.0.1`, aucun correctif en 9.x), puis GHSA-cf2h-pxjq-68xw (**high**, `<=11.0.6`), GHSA-c859-jr93-m5j4 et GHSA-hqmv-qgp3-jx75 (moderate, `<=11.0.7`). GHSA-3924-r96c-gp9w (low, `>=11.0.6 <=11.0.9`) est fermée par la 11.0.10, installée par exception à la quarantaine (exclusion `minimatch@11.0.10`, `# expire: 2026-12-14`). Le second override couvre le `minimatch` de `glob` (`evalite` → `@fastify/static`), que la quarantaine laissait en 11.0.9. Pins exacts parce qu'une 11.0.11 existe depuis le 2026-12-07 | `@hono/vite-dev-server` (0.26.1, `minimatch ^9.0.3`) déclare une version `>=11.0.10` | **GARDER. À partir du 2026-12-14 : retirer l'exclusion, repasser le premier en plancher `>=11.0.10 <12` et supprimer le second si le banc d'essai le dit inerte.** Deux majors forcés : `minimatch` n'est appelé que sur les motifs `exclude` de type chaîne, et ceux des trois apps (comme les défauts) sont tous des `RegExp`. **À revérifier si un motif chaîne est ajouté** |
| `@hono/node-server@>=1.19.10 <2: >=2.1.3 <3` (ajouté le 2026-11-09) | **PORTEUR** — 1.19.17 sans lui | GHSA-rmxm-3fg6-px4f (`serveStatic` décode deux fois le chemin, bypass de middleware) : aucun correctif en 1.x, premier patch en 2.1.3 | `@hono/vite-dev-server` (devDep des 3 apps kpilote, `^1.19.11`) et `@ai-sdk/devtools` (ppg, `^1.13.7`) acceptent une 2.x, **ou** l'advisory reçoit un backport 1.x. **Non remplie au 2026-11-16** : `@hono/vite-dev-server` toujours en 0.26.1 (2026-07-11) ; la 1.19.18 backporte GHSA-jpvv-r467-5p4w mais **pas** GHSA-rmxm (range `>=1.19.10 <2.1.3`, aucun patch 1.x) | **GARDER.** Plafond de major forcé sur de l'outillage dev uniquement : `getRequestListener` et `getConnInfo`, seuls imports du plugin, existent en 2.x ; serveur de dev kpilote-api vérifié identique à `dev` |
| `@hono/node-server: >=1.19.13` | **PORTEUR** — se résout en 1.19.11 sans lui | GHSA-92pp-h63x-v22m (bypass middleware, `<1.19.13`) — **réelle** | ~~« Quand `@prisma/dev` bumpera »~~ **visait le mauvais paquet.** `@prisma/dev@0.24.14` a *supprimé* la dep — mais `prisma@7.8.0` le pinne à `0.24.3` exact. Vraie condition : **quand `prisma` relèvera son pin `@prisma/dev`** (probablement 7.9.0). | **CIBLER** `"@prisma/dev>@hono/node-server": ">=1.19.13 <2"`. Ne **jamais** poser `<2` en global : les 3 apps kpilote sont en `^2.0.8` depuis `8c1d0b548`. |
| `@xmldom/xmldom: >=0.9.10` | **PORTEUR** — 0.9.9 sans lui | 4× **HIGH** (GHSA-2v35-w6hq-6mfw, -f6ww-3ggp-fr8h, -x6wf-f3px-wcqx, -j759-j44w-7fr8) — **réelles** | ~~« stable 5.x de `speech-rule-engine` »~~ **incomplète.** `mathjax-full@3.2.2` déclare `^4.0.6` : même une 5.0.0 stable ne serait pas prise. Vraie condition : **stable 5.x de speech-rule-engine ET bump de `mathjax-full`.** (`latest` = `5.0.0-rc.4`) | **GARDER**, borner `">=0.9.10 <0.10"` |
| `postcss: >=8.5.10` | **PORTEUR** — 8.4.31 sans lui | GHSA-qx2v-qp2m-jg93 — **réelle** | ~~« Bumpera naturellement »~~ **structurellement impossible** : `next@16.2.6` **pinne** `postcss: 8.4.31` (exact, pas un caret). Vraie condition : **quand `next` relèvera son pin** — à retester par `npm view next@<v> dependencies.postcss`. | **GARDER**, borner `">=8.5.10 <9"` |
| `terser: <5.47.0` | **PORTEUR** — 5.48.0 sans lui | **Aucune CVE**, sur aucune version — c'est un **plafond**, pas un plancher | **Échue depuis le 2026-05-21.** Contournement de quarantaine posé le 2026-05-20 ([`77452bbb2`](https://github.com/DITP-pilotage/pilote-2/commit/77452bbb2), #2153) : terser 5.47.1 avait 13 j et bloquait `pnpm deploy --prod` via `minimumReleaseAge`. Sa condition de sortie était « demain ». | **SUPPRIMER.** 5.48.0 a 57 j (quarantaine passée), `vite` peer `^5.16.0` satisfait, devDeps only. |
| `hono: >=4.12.18` | inerte — 4.12.27 sans lui | **9 advisories** dont une **HIGH** (GHSA-88fw-hqm2-52qc, CORS wildcard + credentials). Le doc annonçait « 4 ». Correctifs en 4.12.21 et **4.12.25**. | ~~« quand tous les parents auront bumpé »~~ **non remplie** — et le plancher est **sous** le plancher réel des advisories. | **RELEVER** `">=4.12.25 <5"`. `pilote-ppg-auth` tourne **aujourd'hui** en 4.12.18. |
| `fast-uri: >=3.1.2` | inerte — 3.1.3 sans lui | Aucune advisory sur 3.1.3 **ni** 4.1.0 | ~~« bump des chaînes ajv »~~ **jamais remplie** (ajv n'a pas bougé, `^3.0.1` en `latest`). Le correctif est venu du **backport 3.x de fast-uri**, pas d'ajv. | **SUPPRIMER** — il force 4.1.0 hors du range d'ajv, sans bénéfice. Voir « un override inerte n'est pas inoffensif ». |
| `fast-xml-builder: >=1.1.7` | inerte — 1.2.1 sans lui | GHSA-5wm8-gmm8-39j9 | **Remplie.** `fast-xml-parser@5.7.3` (pinné exact) déclare déjà `^1.1.7` → l'override est redondant tant que le pin tient. | **SUPPRIMER** |
| `mermaid: >=11.15.0` | inerte — 11.16.0 sans lui | GHSA-6m6c-36f7-fhxh + 3 autres | **Remplie** (refresh naturel). | **SUPPRIMER** (ou borner `"<12"`) |
| `uuid@>=11.0.0 <11.1.1: >=11.1.1` | inerte — se résout en **14.0.1** et 8.3.2, aucune version dans le sélecteur | GHSA-w5hq-g745-h8pq | **Remplie.** Le doc anticipait « mermaid loosens le range pour autoriser v14 » — **c'est arrivé**. Plus rien ne traverse la fenêtre `[11.0.0, 11.1.1)`. | **SUPPRIMER** |

> ⚠️ **`pnpm audit` remonte `uuid@8.3.2`** (via `@hookform/devtools`, devDep) sur GHSA-w5hq-g745-h8pq, dont le range est `<11.1.1` — donc 8.3.2 matche. Le sélecteur `uuid@>=11.0.0 <11.1.1` ne le couvre pas. Dev-only, mais une affirmation « 0 vuln » serait fausse.

### Verdicts du 2026-08-25 — 15 overrides au banc d'essai

Le tableau du 2026-07-17 ci-dessus décrit un jeu de 8 overrides. Depuis, la campagne du
2026-07-27 en a ajouté 7 et les actions **SUPPRIMER** du 2026-07-17 ont été appliquées
(`terser`, `fast-xml-builder`, `mermaid`, `uuid` ont disparu ; `hono` a été relevé à
`>=4.12.25 <5`, `postcss` à `>=8.5.18 <9`, `@xmldom/xmldom` borné `<0.10`). L'ensemble compte
désormais **15 overrides**, tous re-testés mécaniquement.

| Override | Verdict mesuré | Preuve du banc d'essai |
|---|---|---|
| `@hono/node-server: >=1.19.13 <2` | **PORTEUR** | se résout en 2.1.0 sans lui |
| `@xmldom/xmldom: >=0.9.10 <0.10` | **PORTEUR** | 0.9.9 sans lui |
| `postcss: >=8.5.18 <9` | **PORTEUR** | 8.4.31 sans lui |
| `sharp: >=0.35.0 <0.36` | **PORTEUR** | 0.34.5 sans lui |
| `js-yaml@>=4 <5: >=4.3.0` | **PORTEUR** | 4.1.1 sans lui |
| `hono: >=4.12.25 <5` | inerte | 4.13.1 sans lui, déjà conforme |
| `brace-expansion@<2: >=1.1.16 <2` | inerte | 1.1.18 sans lui |
| `brace-expansion@>=2 <3: >=2.1.2 <3` | inerte | 2.1.4 sans lui |
| `brace-expansion@>=5 <6: >=5.0.7 <6` | inerte | 5.0.9 sans lui |
| `undici@>=7 <8: >=7.28.0 <8` | inerte | 7.29.0 sans lui |
| `linkify-it@>=5 <6: >=5.0.2 <6` | inerte | 5.0.2 sans lui |
| `immutable@>=4 <5: >=4.3.9 <5` | inerte | 4.3.9 sans lui |
| `js-yaml@<4: >=3.15.0 <4` | inerte | 3.15.1 sans lui |
| `tar@>=7 <8: >=7.5.19 <8` | inerte | 7.5.22 sans lui |
| `fast-uri@>=3 <4: >=3.1.3 <4` | inerte | 3.1.5 sans lui |

#### 🔴 `@hono/node-server` : la condition de sortie est REMPLIE, et l'override est devenu nuisible

**La condition documentée au 2026-07-17 (« quand `prisma` relèvera son pin `@prisma/dev` ») est
atteinte** :

| | avant | après (`prisma 7.9.1`) |
|---|---|---|
| pin `@prisma/dev` dans `prisma` | `0.24.3` exact | **`0.24.17`** exact |
| `@prisma/dev` → `@hono/node-server` | `1.19.11` exact (vulnérable) | **dépendance supprimée** |

Vérifié par `npm view prisma@7.9.1 dependencies`, `npm view @prisma/dev@0.24.17 dependencies`
et le lockfile. **`@prisma/dev` était la seule raison d'être de l'override.** Le ciblage
`"@prisma/dev>@hono/node-server"` recommandé au 2026-07-17 est même devenu **sans objet** :
cette arête n'existe plus.

Consommateurs transitifs restants — inventaire exhaustif (2) :

| Parent | Range déclaré | Sans l'override |
|---|---|---|
| `@hono/vite-dev-server@0.26.1` (devDep des 3 apps) | `^1.19.11` | caret → plafonné `<2`, résout 1.19.17 |
| `@ai-sdk/devtools@0.0.18` (via `pilote-ppg`) | `^1.13.7` | caret → plafonné `<2`, résout 1.19.17 |

Aucun ne peut descendre sous 1.19.13 ni monter en 2.x : **leurs carets suffisent**.

**Le verdict « PORTEUR » du banc d'essai est donc auto-infligé** : l'override n'est porteur que
parce qu'il combat les **dépendances directes** des 3 apps. C'est un cas nouveau, à ajouter aux
deux mises en garde existantes — un override peut être « porteur » sans retenir la moindre
transitive, simplement parce qu'il écrase ce que les apps déclarent.

**Et l'interdit du 2026-07-17 n'a pas été respecté** : `package.json` porte
`"@hono/node-server": ">=1.19.13 <2"` **en global**, alors que le doc écrivait « ne **jamais**
poser `<2` en global ». Conséquence mesurée sur la branche `deps/campagne-2026-08-25` : les 3
apps déclarent `"2.1.0"` dans leur manifeste et **le lockfile installe 1.19.17**. Aucune entrée
2.1.0 n'existe dans le lockfile. Le major est un **mensonge de manifeste**.

> ⚠️ Supprimer cet override libère la v2 **d'un coup** sur les 3 apps, sans qu'aucun test ne
> l'ait jamais exercée (v2 est une réécriture du chemin d'exécution à signature identique :
> `tsc` y est structurellement aveugle). À faire dans un commit dédié, avec oracle complet vert
> **et** E2E, en relisant : lecture du corps de requête (`c.req.valid('json')`, plus gros
> payload `valeurImport/routes.ts:14-22`, `MAX_ROWS = 1000`) ; `app.onError`
> (`framework/errors/errorHandler.ts:23`, tout l'inconnu tombe en 500) ; les 8 sites
> `context.body(null, 204)` de `kpilote-api` ; `serveStatic` + `compress()` des `src/server/index.ts`
> de webapp et admin.

#### `pnpm audit` au 2026-08-25 : 41 → 33 (0 critical, 14 high, 16 moderate, 3 low)

Réparti par app, **3 advisories sur 33 touchent kpilote** — le reste est dans `pilote-ppg`
(25) et `pilote-ppg-auth` (5), tous deux hors périmètre de la campagne :

| App | Advisories | Détail |
|---|---|---|
| `apps/pilote-ppg` | 11 high, 12 moderate, 2 low | hors périmètre |
| `apps/pilote-ppg-auth` | 4 moderate, 1 low | hors périmètre, **et bumpé par personne** |
| `apps/kpilote-webapp` | 2 high | `xlsx` — **aucun patch** (`patched: <0.0.0`), résiduel déjà assumé |
| `apps/kpilote-api` | 1 high | `deepmerge-ts@7.1.5` (requiert `>=8.0.0`), via `@prisma/config`. **Préexistant** : déjà présent dans le lockfile de `dev`. Sortie : bump amont de Prisma, ou override `>=8.0.0` (non testé — `@prisma/config` pourrait ne pas le supporter) |

#### 🔴 Quatre planchers d'overrides sont repassés SOUS l'advisory qu'ils corrigeaient

Le motif décrit pour `hono` au 2026-07-17 (« le plancher est **sous** le plancher réel des
advisories ») n'était pas un accident : il se reproduit dès qu'une advisory est révisée à la
hausse après la pose de l'override. **À vérifier systématiquement à chaque campagne.**

| Override | Plancher posé | Advisory exige | Installé |
|---|---|---|---|
| `brace-expansion@<2` | `>=1.1.16` | **`>=1.1.18`** | **1.1.16** ❌ |
| `brace-expansion@>=5 <6` | `>=5.0.7` | **`>=5.0.9`** | **5.0.7** ❌ |
| `hono` | `>=4.12.25` | **`>=4.12.34`** | 4.12.27 ❌ (ppg-auth) |
| `@hono/node-server` | `>=1.19.13` | **`>=1.19.15`** | 1.19.14 ❌ (ppg-auth) |

> Note : la ligne `brace-expansion@>=5 <6` demandait `>=5.0.8` en juillet. L'advisory a depuis
> été révisée à `>=5.0.9` — d'où l'intérêt de relire le `patched_versions` réel plutôt que la
> consigne écrite la campagne précédente.

**`brace-expansion@<2` est la démonstration la plus nette de « un override inerte n'est pas
inoffensif »** : le banc d'essai mesure que **sans** l'override la résolution monte à **1.1.18**
(saine), alors qu'**avec** lui le lockfile conserve **1.1.16** (high). Le plancher est assez bas
pour tolérer la version vulnérable, et rien ne force la re-résolution puisque `ppg` est hors du
filtre kpilote. L'override ne *cause* pas la vulnérabilité — mais son absence l'aurait corrigée.

Même effet pour `@hono/node-server` : le retirer (sa condition de sortie est remplie, cf. plus
haut) ferait remonter `ppg-auth` au-dessus du plancher de l'advisory par son propre caret.

#### Les 6 advisories résiduelles (2026-08-31, fin de la stack ppg)

Point d'arrivée de la campagne : **41 → 6**. Le tableau du 2026-08-26 en listait 9 ; trois ont
été fermées depuis (`deepmerge-ts`, `sanitize-html`, `echarts` — cette dernière par le lot
in-range de ppg).

| Sévérité | Paquet | Installé → requis | App | Tirée par | Pourquoi ça résiste |
|---|---|---|---|---|---|
| high ×2 | `xlsx` | 0.18.5 → **aucun correctif** | kpilote-webapp | dep directe (`^0.18.5`) | `patched_versions: <0.0.0` — SheetJS est **hors registre npm**. Sortie : pin CDN ou remplacement |
| high ×2 | `immutable` | 3.8.3 → `>=4.3.9` | pilote-ppg | `swagger-ui-react` → `react-immutable-proptypes@2.2.0` | La ligne **3.x n'a pas de correctif**, et le parent déclare un peer `immutable` 3.x : forcer la 4.x casse `swagger-ui-react`. Sortie : que ce dernier lâche immutable 3 |
| moderate | `uuid` | 8.3.2 → `>=11.1.1` | pilote-ppg | `@hookform/devtools` (`^4.4.0`) | **Dev-only.** Le correctif est **3 majeures** plus loin ; un override sur la ligne 8.x serait un saut non testé pour un outil de développement |
| low | `esbuild` | 0.25.12 → `>=0.28.1` | pilote-ppg-auth | `vite@8.2.1` (lui-même via `tsx`) | `pilote-ppg-auth` déclare `esbuild: "^0.25.0"` : **son caret plafonne sous 0.26**. La 0.28.2 est pourtant déjà dans l'arbre pour d'autres consommateurs. Serveur de dev uniquement |

**Aucune n'est corrigeable par un relèvement de plancher ni par un override raisonnable** —
c'est ce qui les distingue des 35 fermées pendant la campagne. Deux n'ont aucun correctif publié,
deux sont bloquées par un parent, une demande un saut de 3 majeures sur un outil de dev.

> #### 🔴 Le trou structurel : `pilote-ppg-auth`
>
> La seule résiduelle *techniquement* triviale — `esbuild`, dont la version corrigée est déjà
> dans l'arbre — est bloquée par un caret dans le manifeste de `pilote-ppg-auth`. Or cette app
> est **hors périmètre de `pnpm deps:campagne`** et, comme ce document le note depuis le
> 2026-07-17, **elle n'est bumpée par personne**.
>
> Elle a bénéficié par ricochet des planchers d'overrides relevés côté kpilote — ses 5 advisories
> `hono` et `@hono/node-server` sont tombées sans qu'on y touche — mais **ses dépendances
> directes ne bougeront jamais** tant que personne ne s'en occupe. C'est le seul angle mort qui
> subsiste à la fin de cette campagne, et il mérite son propre ticket plutôt qu'un énième report.


#### Les 9 advisories résiduelles (2026-08-26) — état intermédiaire, conservé pour trace

| Sévérité | Paquet | Correctif | App | Tirée par | Statut |
|---|---|---|---|---|---|
| high ×2 | `xlsx` | **aucun** (`<0.0.0`) | kpilote-webapp | dep directe | SheetJS est hors registre npm. Décision séparée : pin CDN ou remplacement |
| high | `deepmerge-ts` | `>=8.0.0` | kpilote-api | `prisma` → `@prisma/config` | **Override testé et validé**, en attente de quarantaine (~2026-08-30) |
| high ×2 | `immutable` (3.8.3) | `>=4.3.9` | pilote-ppg | `swagger-ui-react` → `react-immutable-proptypes` | Ligne 3.x **sans patch**. Forcer 4.x casse `swagger-ui-react`. Sortie : swagger-ui-react lâche immutable 3.x |
| moderate | `echarts` (6.0.0) | `>=6.1.0` | pilote-ppg | dep directe | **6.1.0 est déjà dans l'arbre.** Bump direct côté ppg, hors périmètre kpilote |
| moderate | `sanitize-html` (2.17.0) | `>=2.17.5` | pilote-ppg | dep directe **pinnée exact** | Relever le pin côté ppg |
| moderate | `uuid` (8.3.2) | `>=11.1.1` | pilote-ppg | `@hookform/devtools` | **dev-only.** Un override `>=11.1.1` sur la ligne 8.x serait un saut de 3 majors — à ne pas forcer |
| low | `esbuild` (0.25.12) | `>=0.28.1` | pilote-ppg | `tsx` | Serveur de dev uniquement. `0.28.2` est déjà dans l'arbre pour d'autres consommateurs |

**Aucune n'est corrigeable par un simple relèvement de plancher** : c'est ce qui les distingue des
10 traitées ci-dessus. Quatre relèvent de `pilote-ppg` (hors périmètre de l'outil de campagne),
deux n'ont pas de correctif publié, une attend la quarantaine.

> **Le motif à retenir de cette campagne** : sur les 32 advisories fermées, **aucune** n'a
> demandé de bump applicatif. Elles sont tombées en relevant des planchers d'overrides qui
> avaient dérivé sous leur advisory, et en réintroduisant un override supprimé à tort. Une
> advisory est révisée à la hausse sans prévenir : **relire `patched_versions` à chaque campagne
> plutôt que la consigne écrite la campagne d'avant.**

#### Conditions de sortie échues et non appliquées

| Override | Plancher actuel | Ce que le doc demandait | État au 2026-08-25 |
|---|---|---|---|
| `brace-expansion@>=5 <6` | `>=5.0.7` | relever à `>=5.0.8` « après le ~2026-08-06 » | **19 j de retard**, et l'advisory demande désormais `>=5.0.9` (cf. tableau ci-dessus). `5.0.7` **est installé** (via `minimatch@10.2.5`, dev-only) |
| `fast-uri@>=3 <4` | `>=3.1.3` | relever à `>=3.1.4` « après le ~2026-08-02 » | Résolution actuelle 3.1.5, donc conforme **en fait** — mais le plancher laisse repasser 3.1.3. Cas d'école : « inerte » au banc d'essai, condition de sortie non remplie |
| quarantaine `next-auth` beta.32 | — | fenêtre fragile jusqu'au ~2026-08-03 | **Échue**, la contrainte est levée |

Historique supprimé lors de la campagne d'avril 2026 :

| Override supprimé | Raison d'origine | Pourquoi on peut s'en passer aujourd'hui |
|---|---|---|
| `lodash-es: 4.17.23` | Forcer une version "safe" face aux CVE proto pollution / code injection dans la chaîne `nextra → mermaid → chevrotain` | Les sous-deps résolvent maintenant `4.18.1` (safe) naturellement |
| `@tiptap/core, @tiptap/pm, @tiptap/extensions: 3.22.3` | Forcer la cohérence du bloc tiptap | Tous les `@tiptap/*` en deps directes sont pinnés à `3.22.3` → dedupe naturelle sans override |
| `@asamuzakjp/css-color → @csstools/css-tokenizer: ^4.0.0` | Workaround conflit de versions dans la chaîne jsdom/cssstyle de `isomorphic-dompurify@1.x` | Pas d'impact observé sans l'override ; à disparaître complètement quand on passera `isomorphic-dompurify` en v3 |

### Verdicts du 2026-09-10 — 16 overrides au banc d'essai

Campagne `deps/campagne-2026-09-10`. L'ensemble compte **16 overrides** (les 15 du 2026-08-25,
moins les trois retirés avec Nextra — `nextra>zod`, `nextra-theme-docs>zod`, `mermaid` et
`linkify-it` — plus `eslint-plugin-sonarjs>typescript` et `deepmerge-ts` posés depuis).

| Override | Verdict mesuré | Preuve du banc d'essai |
|---|---|---|
| `@hono/node-server: >=1.19.15 <2` | **PORTEUR** | se résout en 2.1.1 sans lui |
| `js-yaml@>=4 <5: >=4.3.1 <5` | **PORTEUR** | 4.1.1 sans lui |
| `deepmerge-ts: >=8.0.0 <9` | **PORTEUR** | 7.1.5 sans lui |
| `@xmldom/xmldom: >=0.9.10 <0.10` | inerte | **absent de l'arbre** sans lui |
| `eslint-plugin-sonarjs>typescript: 5.9.3` | inerte | **absent de l'arbre** sans lui |
| `hono: >=4.12.34 <5` | inerte | 4.13.5 sans lui |
| `postcss: >=8.5.23 <9` | inerte | 8.5.26 sans lui |
| `sharp: >=0.35.0 <0.36` | inerte | 0.35.4 sans lui |
| `brace-expansion@<2: >=1.1.18 <2` | inerte | 1.1.18 sans lui |
| `brace-expansion@>=2 <3: >=2.1.2 <3` | inerte | 2.1.4 sans lui |
| `brace-expansion@>=5 <6: >=5.0.9 <6` | inerte | 5.0.9 sans lui |
| `undici@>=7 <8: >=7.29.0 <8` | inerte | 7.29.0 sans lui |
| `immutable@>=4 <5: >=4.3.9 <5` | inerte | 4.3.9 sans lui |
| `js-yaml@<4: >=3.15.1 <4` | inerte | 3.15.2 sans lui |
| `tar@>=7 <8: >=7.5.21 <8` | inerte | 7.5.22 sans lui |
| `fast-uri@>=3 <4: >=3.1.4 <4` | inerte | 3.1.6 sans lui |

#### 🔴 Six planchers sur seize étaient repassés sous leur advisory — troisième campagne consécutive

Le motif n'est plus une surprise, c'est une **récurrence** : il s'est produit au 2026-07-17, au
2026-08-25, et de nouveau ici. Une advisory est révisée à la hausse sans prévenir, et le plancher
posé la campagne d'avant passe dessous. **Relire `first_patched_version` à chaque campagne est
donc une étape obligatoire, pas une précaution.**

Relevé contre l'API GitHub Advisory (`/advisories?ecosystem=npm&affects=<paquet>`) :

| Override | Plancher posé | Advisory exige | Sévérité |
|---|---|---|---|
| `hono` | 4.12.34 | **4.13.5** | 3 medium |
| `sharp` | 0.35.0 | **0.35.4** | 1 high |
| `js-yaml@<4` | 3.15.1 | **3.15.2** | 1 high |
| `js-yaml@>=4 <5` | 4.3.1 | **4.3.2** | 1 high |
| `fast-uri@>=3 <4` | 3.1.4 | **3.1.6** | 4 high |
| `brace-expansion@>=2 <3` | 2.1.2 | **2.1.4** | 1 high |

Les six versions correctives ont été publiées entre le 2026-07-30 et le 2026-08-26, donc toutes
au-delà des 14 j de `minimumReleaseAge` : **aucun contournement de quarantaine n'a été nécessaire.**
Les six planchers ont été relevés dans le commit `aac4fe92d`.

Les dix autres planchers étaient conformes : `postcss` (8.5.23), `tar` (7.5.21), `undici` (7.29.0),
`brace-expansion@<2` (1.1.18), `brace-expansion@>=5 <6` (5.0.9), `immutable@>=4 <5` (4.3.9),
`deepmerge-ts` (8.0.0), `@hono/node-server` (1.19.15 sur la ligne 1.x).

#### 🔴 Trois overrides CAUSAIENT l'advisory qu'ils devaient fermer

C'est la forme la plus forte de « un override inerte n'est pas inoffensif », et elle est **mesurée**,
pas supposée. Le banc d'essai montre que **sans** l'override la résolution monte à la version
corrigée, alors qu'**avec** lui le lockfile restait sous l'advisory.

| Paquet | Retenu à | Sans l'override | Coût | App touchée |
|---|---|---|---|---|
| `js-yaml` (ligne 3.x) | 3.15.1 | **3.15.2** | 2 high | `pilote-ppg` |
| `sharp` | 0.35.3 | **0.35.4** | 1 high | `pilote-ppg` |
| `hono` | 4.13.1 | **4.13.5** | 3 medium | `pilote-ppg-auth` |

Le mécanisme est toujours le même : `pilote-ppg` et `pilote-ppg-auth` sont hors du filtre kpilote,
donc `pnpm update` ne les re-résout jamais. Seul le plancher de l'override décide de leur version, et
un plancher qui dérive les cloue sous le correctif. **Relever les six planchers a fermé six
advisories dans deux apps qu'on n'a pas touchées.**

#### `@xmldom/xmldom` : supprimé, la suppression de Nextra l'a rendu sans objet

Le banc d'essai est sans ambiguïté : **sans l'override, le paquet est absent de l'arbre**. La chaîne
qui le tirait (`nextra → mathjax-full → speech-rule-engine`) a disparu avec l'ancien centre d'aide.
La condition de sortie documentée au 2026-07-17 (« stable 5.x de speech-rule-engine **et** bump de
`mathjax-full` ») n'a jamais été remplie — elle est devenue **sans objet**, ce qui n'est pas la même
chose et méritait d'être distingué. Huit advisories high tombent avec lui.

#### Override enfin documenté : `eslint-plugin-sonarjs>typescript`

Posé par la campagne du 2026-08-25 (`a1efd48af`, PR #2332) et **jamais entré dans ce tableau** —
exactement le trou que la règle « documenter la raison ici » sert à éviter. Il aura fallu une
campagne pour s'en apercevoir.

| Override | Raison | Condition de sortie |
|---|---|---|
| `eslint-plugin-sonarjs>typescript: 5.9.3` | `eslint-plugin-sonarjs` déclare `typescript: ">=5 <6.1.0"` en **dépendance normale**, pas en peer : sans l'override il tire sa propre copie de TypeScript à côté des `5.9.3` pinnés des apps. Le pin ciblé la dédoublonne. | Quand `eslint-plugin-sonarjs` passera `typescript` en peer, ou quand les apps quitteront le pin `5.9.3`. |

À noter : c'est le **seul** override du fichier écrit sous la forme ciblée `parent>enfant`, celle que
ce document recommande depuis le 2026-07-17.

**Retiré le 2026-09-16.** `eslint-plugin-sonarjs` a disparu avec le passage de `pilote-ppg` à
oxlint : l'override n'avait plus de parent. Sa condition de sortie — « quand les apps quitteront le
pin `5.9.3` » — s'est réalisée en même temps, les 7 workspaces étant passés en TypeScript 7.0.2.

#### Audit : 28 → 12 sur la campagne

| Étape | Advisories |
|---|---|
| départ, sur `dev` | **28** (0 critical, 14 high, 14 moderate) |
| après le lot in-range | 18 |
| après le relèvement des six planchers | **12** (0 critical, 7 high, 7 moderate) |

**Le point contre-intuitif de cette campagne** : la suppression de Nextra a bien produit son effet —
`nextra`, `mermaid`, `linkify-it`, `uuid` et `@xmldom/xmldom` ont entièrement quitté l'arbre — mais
le compte était **remonté de 6 à 28** entre la fin de la campagne d'août et le 2026-09-10. La cause
n'est pas une régression du dépôt : c'est une salve d'advisories publiées fin août sur des paquets
déjà présents, sous des planchers qui n'avaient pas bougé.

Les 12 résiduelles :

| Sévérité | Paquet | Installé → requis | App | Pourquoi ça résiste |
|---|---|---|---|---|
| high ×2 | `xlsx` | 0.18.5 → **aucun correctif** | kpilote-webapp | `patched_versions: <0.0.0`, SheetJS hors registre npm |
| high ×1 + moderate ×1 | `mysql2` | 3.15.3 → `>=3.23.1` | kpilote-api | voir ci-dessous |
| high ×2 | `immutable` | 3.8.3 → `>=4.3.9` | pilote-ppg | ligne 3.x sans correctif, tenue par `swagger-ui-react` |
| high ×1 | `@faker-js/faker` | → `>=10.5.0` | pilote-ppg | dep directe, hors périmètre |
| high ×1 + moderate ×1 | `@tiptap/core` | → `>=3.30.4` | pilote-ppg | kpilote est déjà en 3.30.5 ; ppg a son propre bloc |
| moderate ×1 | `csv-parse` | → `>=7.0.2` | pilote-ppg | dep directe, hors périmètre |
| moderate ×2 | `vitest`, `@vitest/mocker` | → `>=4.1.11` | pilote-ppg, pilote-ppg-auth | kpilote est déjà en 4.1.11 |

**Côté kpilote il ne reste que `xlsx` et `mysql2`.** Quatre des résiduelles ppg (`@faker-js/faker`,
`@tiptap/core`, `csv-parse`, `vitest`) sont des **deps directes de ppg fermables par un simple bump**,
contrairement aux résiduelles d'août dont aucune ne l'était. Elles méritent leur propre passage.

#### `mysql2` : advisory réelle, mais inatteignable

`prisma` **pin `mysql2` à `3.15.3` exact** — vérifié sur `prisma@7.9.1` comme sur `8.1.0-dev.2`, le
pin ne bouge pas. Les advisories exigent `>=3.22.0` (high, fuite de credentials en clair par
downgrade du plugin d'auth) et `>=3.23.1` (moderate, bombe de décompression zlib).

**Le projet n'ouvre jamais de connexion MySQL** : `apps/kpilote-api/prisma/schema.prisma:10` déclare
`provider = "postgresql"` et l'app utilise `@prisma/adapter-pg`. Prisma embarque le driver MySQL sans
qu'il soit jamais chargé.

Sortie : que Prisma relève son pin. Un override `mysql2: ">=3.23.1 <4"` fermerait les deux lignes,
mais **il n'a pas été passé au banc d'essai** — un pin exact en amont est en général le signe d'une
contrainte de protocole. À tester avant de l'appliquer, pas à poser à l'aveugle.

### 🔴 Le moteur de campagne ne connaît pas la notion de décision délibérée

C'est le constat structurant du 2026-09-10, et il vaut plus que n'importe lequel des quatre majors
pris séparément. **Les quatre majors proposés visaient une mauvaise cible, et trois d'entre eux
annulaient une décision écrite dans ce document.**

| Major | Ce que le moteur a fait | Ce que la décision disait |
|---|---|---|
| `typescript` 5.9.3 → 7.0.2 | monté dans les 3 apps, lint cassé partout | « elles restent en `5.9.3` par pin exact, **et c'est volontaire** » |
| `@types/node` 24.13.3 → 26.4.0 | monté dans **5** paquets | plafond `^24.13.3` posé en août sur ces mêmes 5 paquets |
| `@hono/node-server` 1.19.17 → 2.1.1 | manifestes réécrits, lockfile inchangé | « ne **jamais** poser `<2` en global » — l'override est toujours là |
| `prisma` 7.9.1 → 8.1.0-dev.2 | préversion non balisée | aucune, mais la cible n'existe pas comme produit |

Trois défauts d'outillage distincts en sont la cause :

1. **Aucun mécanisme de plafond persistant.** Un pin exact ou un caret plafonnant n'est, pour le
   chemin « major », qu'une version à relever. Un plafond qui vit dans un `package.json` ne survit
   pas à une campagne — mesuré : celui d'août a tenu exactement une campagne. Seul `pnpm.overrides`
   survivrait.
2. **Aucun filtre de préversion.** `scripts/deps-campagne/lib/outdated.mjs` lit `info.latest` verbatim ;
   `semver.coerce` ne sert qu'à calculer `isMajor`. Mesuré : `pnpm outdated` a rapporté
   `prisma → 8.1.0-dev.2`, un build de développement **qu'aucune balise npm ne référence** —
   ce n'est donc même pas la dist-tag `latest`, c'est le plus grand numéro publié.
3. **Le rapport d'échec tronque par le mauvais bout.** `extrait()` garde les **20 premières** lignes
   de la sortie. Pour `pnpm lint` comme pour `vitest`, ces 20 lignes sont le préambule pnpm et le
   bruit de migration : le message d'erreur réel n'y est jamais. De plus `lint.stdout || lint.stderr`
   écarte entièrement stderr dès que stdout est non vide. Conséquence mesurée : l'échec du bump
   TypeScript a été enregistré **sans une seule ligne d'erreur**, et il a fallu le reproduire à la
   main pour apprendre qu'il s'agissait de `typescript-eslint does not support TS 7.0`. Correctif :
   garder les dernières lignes, et concaténer stderr au lieu de le remplacer.

Un quatrième point, moins grave mais coûteux : **le moteur exige Node `24.9.0` sans le vérifier.**
Lancé sous Node 24.20.0, le warning `Unsupported engine` de pnpm se mêle à la sortie de
`pnpm outdated -r --format json` et fait échouer le parse JSON dès la première commande. Le message
d'erreur est correct mais ne dit pas que la cause est la version de Node.

### 🔴 Le moteur répare le mensonge de manifeste, puis le recrée

Le mécanisme décrit au 2026-08-25 est maintenant observé en entier, sur un seul run :

1. Le lot in-range (`04f9a9040`) réécrit `@hono/node-server` de `"2.1.0"` — le pin exact hérité du
   mensonge d'août — vers **`"^1.19.17"`**, la version réellement présente dans le lockfile.
   **`pnpm update` a donc guéri le manifeste.**
2. Le commit major (`ac6d29b3f`), quelques minutes plus tard, réécrit **`"2.1.1"`** en pin exact,
   tandis que le lockfile reste sur `1.19.17` puisque l'override le contraint.

Le mensonge est recréé par le moteur lui-même, immédiatement après avoir été réparé. Tant que
l'override global `<2` coexiste avec le chemin « major », le cycle se répète à chaque campagne.

### Second passage du 2026-09-10 — 15 overrides, après extension du périmètre à ppg

Rejoué après l'élargissement du moteur à tout le monorepo et les bumps de ppg. Protocole
inchangé : retrait de l'override, install, **re-résolution forcée**, observation.

| Override | Verdict | Sans lui |
|---|---|---|
| `@hono/node-server: >=1.19.15 <2` | **PORTEUR** | 2.1.1 et 1.19.17 |
| `js-yaml@>=4 <5: >=4.3.2 <5` | **PORTEUR** | 4.3.1 apparaît — **sous l'advisory** |
| `deepmerge-ts: >=8.0.0 <9` | **PORTEUR** | 7.1.5 |
| `hono: >=4.13.5 <5` | inerte | 4.13.5 |
| `postcss: >=8.5.23 <9` | inerte | 8.5.26 et 8.5.23 |
| `sharp: >=0.35.4 <0.36` | inerte | 0.35.4 |
| `brace-expansion@<2`, `@>=2 <3`, `@>=5 <6` | inerte | 1.1.18, 2.1.4, 5.0.9 |
| `undici@>=7 <8: >=7.29.0 <8` | inerte | 7.29.0 et 8.10.0 |
| `immutable@>=4 <5: >=4.3.9 <5` | inerte | 4.3.9 |
| `js-yaml@<4: >=3.15.2 <4` | inerte | 3.15.2 |
| `tar@>=7 <8: >=7.5.21 <8` | inerte | 7.5.22 |
| `fast-uri@>=3 <4: >=3.1.6 <4` | inerte | 3.1.6 |
| `eslint-plugin-sonarjs>typescript: 5.9.3` | inerte | absent de l'arbre |

**Aucun n'est supprimé.** Les douze inertes le sont parce que la résolution naturelle est
*aujourd'hui* au-dessus de leur plancher — pas parce que leur raison a disparu. Les retirer
rouvrirait la porte au prochain rafraîchissement du lockfile. C'est la distinction que ce document
martèle depuis le 2026-07-17 : « inerte » répond à *puis-je le retirer sans casser maintenant ?*,
pas à *sa raison tient-elle encore ?*.

Deux cas méritent d'être suivis nommément.

**`@hono/node-server` reste porteur pour une mauvaise raison.** Sans lui la résolution donne 2.1.1,
c'est-à-dire ce que les trois apps déclarent elles-mêmes. Il n'est donc porteur que parce qu'il
combat les manifestes, pas parce qu'il retient une transitive. **Le mensonge de manifeste est
toujours là** : les apps annoncent `2.1.1`, le lockfile installe `1.19.17`.

**`immutable@>=4 <5` est devenu inerte pour une bonne raison, elle.** Voir ci-dessous.

### 🟢 La condition de sortie d'`immutable` était remplie depuis juillet, sans que personne le voie

Ce document affirmait les deux advisories high d'`immutable` non corrigeables, avec pour condition
de sortie « que `swagger-ui-react` lâche immutable 3 ». **C'est fait depuis la 5.32.11, publiée le
2026-07-22.**

| Version de `swagger-ui-react` | `immutable` déclaré |
|---|---|
| `5.32.1` (celle qui était épinglée) | `^3.x.x` → **3.8.3**, ligne sans correctif |
| `5.32.11` et suivantes | `^4.3.9` — exactement la version corrigée |
| `5.32.15` | `^5.1.9` |

Le dépôt a d'abord été monté en **5.32.14**, la plus récente qui franchit les 14 j de
`minimumReleaseAge`. `immutable@3.8.3` a disparu de l'arbre.

**Puis le paquet a été supprimé, parce qu'il n'était plus utilisé du tout.**

**Corrige aussi une croyance fausse de ce document** : `swagger-ui-react` est très maintenu, trois
versions publiées en août et septembre 2026. Le paquet réellement abandonné de la chaîne est
`react-immutable-proptypes`, dernier publié en 2022 — mais son peer sur `immutable` est **ouvert**
(`>=3.6.2`), donc il ne bloque rien. C'était le pin exact de `swagger-ui-react` qui bloquait, pas
l'écosystème.

**Leçon générale** : une condition de sortie écrite n'est utile que si quelqu'un la teste. Celle-ci
était vraie depuis sept semaines. Ajouter la vérification des conditions de sortie au banc d'essai
mécanique, plutôt que de la laisser en prose, éviterait ce genre de dette dormante.



### 🔴 `swagger-ui-react` était une dépendance morte depuis sept mois — 108 paquets pour rien

Le vrai correctif n'était pas le bump, c'était le retrait.

**Aucun fichier source du dépôt n'importe `swagger-ui-react`.** Le commit `051274f6c` du 2026-02-17
(« fix: swagger a cause de turbo », PR #1912) a remplacé l'import npm par un **bundle copié dans
`public/swagger-ui/`** :

```diff
-import "swagger-ui-react/swagger-ui.css";
-const DynamicSwaggerUI = dynamic(() => import("swagger-ui-react"), { ssr: false, … });
+<Script src="/swagger-ui/swagger-ui-bundle.js" onLoad={initSwaggerUI} />
```

Depuis, `apps/pilote-ppg/src/pages/swagger.tsx` charge un fichier statique et appelle
`window.SwaggerUIBundle`. Le paquet npm et ses types étaient payés sans être utilisés.

**Coût mesuré du retrait : −108 paquets**, dont toute la famille `@swagger-api/apidom-*`,
`swagger-client`, `redux`, `ramda`, `prismjs`, `react-inspector` (à l'origine des warnings de peer
React 19), `react-immutable-proptypes` — et surtout **trois paquets à build natif**
(`tree-sitter`, `tree-sitter-json`, `@tree-sitter-grammars/tree-sitter-yaml`) qui occupent encore
des lignes de `pnpm.onlyBuiltDependencies` à la racine.

Vérifié après retrait : `tsc` à 0 erreur, `pnpm lint` vert, 1773 tests verts, et les deux fichiers
de `public/swagger-ui/` intacts. **Aucune ligne d'interface touchée.**

#### Ce qui reste à traiter sur ce sujet

| Point | État |
|---|---|
| Le bundle servi est `swagger-ui-dist@5.31.0` | vérifié par empreinte SHA-256. Figé depuis décembre 2025, **1,7 Mo commités dans git**. Le pin du `package.json` ne pilotait donc rien |
| Sortie propre | ajouter `swagger-ui-dist` en **devDependency** et copier le fichier au build via `copy-assets.js`, qui existe déjà. Ce paquet a **1 dépendance et 0 peer** — aucun couplage React |
| Le bouton « Try it out » | très probablement **déjà inopérant en production** : la CSP `connect-src` de `apps/pilote-ppg/src/proxy.ts` n'autorise pas le serveur déclaré dans la spec. Soit on l'ouvre, soit on masque le bouton plutôt que d'exposer un contrôle mort |
| Réimplémentation maison | chiffrée à **5,5 j-h** en lecture seule, **10,5 j-h** avec interaction. **Injustifiable** : le retrait a déjà ramené l'empreinte à zéro paquet |

#### La leçon, au-delà de swagger

Une dépendance retirée du code mais laissée dans le `package.json` ne coûte pas « un peu » : elle
coûte sa clôture transitive entière, ici **108 paquets et 3 builds natifs**, plus les advisories
qu'elle traîne. Elle est restée sept mois, et la campagne l'a d'abord *bumpée* avant de s'apercevoir
qu'elle était morte. **Vérifier qu'une dépendance est importée quelque part devrait précéder tout
bump**, et c'est mécanisable : un grep sur les imports, croisé avec les dépendances déclarées.

### `xlsx` : les deux dernières high de kpilote, et ce qu'elles coûtent vraiment

> **Tranché le 2026-10-19 : option 1, tarball officiel `0.20.3`.** Voir « Dépendances hors
> registre » et « Correctif sécu du 2026-10-19 ». L'analyse ci-dessous reste la référence pour la
> sortie vers `read-excel-file` + `papaparse`.

| | |
|---|---|
| Advisories | prototype pollution (`<0.19.3`) et ReDoS (`<0.20.2`), les deux **high** |
| `patched_versions` | `<0.0.0` — aucune version npm ne les corrige |
| Installé | `0.18.5`, la dernière publiée sur npm |

SheetJS a quitté le registre npm : les versions corrigées n'existent que sur son propre CDN.

**La surface d'usage est minuscule, et c'est ce qui rend la sortie abordable.** Un seul module de
production charge la bibliothèque, en import **dynamique** :
`apps/kpilote-webapp/src/components/import-valeurs/lecture/fichierVersMatrice.ts`. Il lit un fichier
CSV ou Excel déposé par l'utilisateur et le rend en matrice de cellules brutes. Deux appels au
total : `XLSX.read` et `XLSX.utils.sheet_to_json`. Les autres API (`write`, `book_new`,
`aoa_to_sheet`, `book_append_sheet`) ne servent qu'à fabriquer les fixtures du test voisin.

Trois sorties possibles, par coût croissant :

1. **Épingler la distribution officielle du CDN**, ce que SheetJS documente :
   `"xlsx": "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"` (URL vérifiée disponible le
   2026-09-10). Ferme les deux advisories sans toucher au code. Coût : une dépendance hors registre,
   donc hors `pnpm audit` et hors `minimumReleaseAge`.
2. **Remplacer par une bibliothèque maintenue** sur le registre. La surface à couvrir est « lire un
   classeur, rendre une matrice », donc le remplacement est circonscrit à un fichier.
3. **Assumer le résiduel.** L'entrée est un fichier fourni par un utilisateur authentifié, et la
   lecture est côté navigateur. À arbitrer, pas à supposer.

**L'exposition est côté navigateur uniquement.** `fichierVersMatrice` n'est appelé que depuis le
hook `useImportValeurs`, et rien du serveur de la webapp ne charge la bibliothèque. Un attaquant
devrait donc fabriquer un fichier malveillant et se le déposer à lui-même, dans son propre onglet,
avec un compte authentifié. Les deux advisories restent réelles mais ne sont pas une porte d'entrée
vers l'infrastructure.

Alternatives évaluées le 2026-09-10 :

| Option | Maintenu | Deps | Couvre le CSV | Changement de code |
|---|---|---|---|---|
| tarball officiel SheetJS (`0.20.3`) | oui | 0 | oui | **aucun** |
| `@e965/xlsx@0.20.3` | republication | 0 | oui | aucun |
| `read-excel-file` + `papaparse` | oui, août 2026 | 4 + 0 | via `papaparse` | oui, un module et ses tests |
| `exceljs` | dernière sortie **déc. 2024** | 9 | non | oui |

**`@e965/xlsx` est à écarter** : republication par **un seul individu**, depuis un dépôt nommé
`sheetjs-npm-publisher`. Le contenu est probablement identique à l'officiel, mais c'est déléguer la
chaîne d'approvisionnement à une personne. **`exceljs` aussi** : 21 mois sans sortie, 9 dépendances,
et il ne lit pas le CSV.

Restent deux vraies voies. Le tarball officiel ferme les deux advisories sans toucher une ligne, au
prix de sortir du registre — donc de `pnpm audit` et de `minimumReleaseAge`. La bascule vers
`read-excel-file` + `papaparse` ramène dans le registre avec deux bibliothèques maintenues sous
licence MIT, au prix d'un branchement sur le type de fichier et d'une réécriture des fixtures du
test, qui fabriquent aujourd'hui les classeurs avec `XLSX.write`. Environ une journée.

C'est une décision produit, pas un bump : elle ne sera jamais prise par une campagne.

### `mysql2` : advisory réelle, inatteignable, et durable

`prisma` épingle `mysql2` à `3.15.3` **exact** ; les advisories exigent `>=3.22.0` et `>=3.23.1`.
Le projet est en **PostgreSQL** avec `@prisma/adapter-pg` : Prisma embarque le driver MySQL sans
jamais le charger. Sortie : que Prisma relève son épinglage. Un override `mysql2: ">=3.23.1 <4"`
fermerait les deux lignes mais **n'a pas été passé au banc d'essai** — un pin exact en amont signale
en général une contrainte de protocole.

### Trajectoire de l'audit sur la campagne : 28 → 4

| Étape | Advisories |
|---|---|
| Départ, sur `dev` | **28** (14 high, 14 moderate) |
| Lot in-range | 18 |
| Relèvement de six planchers d'overrides | 12 |
| `vitest` 4.1.11 sur ppg et ppg-auth | 10 |
| `csv-parse` 7, `@faker-js/faker` 10, alignement tiptap | 6 |
| `swagger-ui-react` 5.32.14 | **4** (0 critical, 3 high, 1 moderate) |

Les quatre restantes sont `xlsx` ×2 et `mysql2` ×2, toutes deux traitées ci-dessus. **Aucune n'est
fermable par un bump.**

### Verdicts du 2026-09-22 — 13 overrides au banc d'essai

**Porteurs : 2. Inertes : 11, dont 4 dont le sélecteur ne matche plus rien.**

| Override | Type | Banc d'essai | Condition de sortie | Remplie ? |
|---|---|---|---|---|
| `hono` | plancher | **PORTEUR** (verdict contesté, voir ci-dessous) | « quand tous les parents auront bumpé » | ✅ |
| `deepmerge-ts` | plancher | **PORTEUR** — 7.1.5 sans lui | « bump amont de Prisma » | ❌ |
| `postcss` | plancher | inerte | « quand next relèvera son pin » | ✅ **enfin** |
| `sharp` | plancher | inerte | *non documentée* | ✅ de fait |
| `undici@>=7 <8` | plancher | inerte | *non documentée* | ✅ de fait |
| `js-yaml@<4` | plancher | inerte | *non documentée* | ✅ de fait |
| `fast-uri@>=3 <4` | plancher | inerte | « bump des chaînes ajv » — **inexécutable** | ✅ par un autre chemin |
| `brace-expansion@>=2 <3` | plancher | inerte | *non documentée* | ✅ de fait |
| `tar@>=7 <8` | **sélecteur vide** | — | *non documentée* | sans objet |
| `brace-expansion@<2` | **sélecteur vide** | — | *non documentée* | sans objet |
| `brace-expansion@>=5 <6` | **sélecteur vide** | — | *non documentée* | sans objet |
| `js-yaml@>=4 <5` | **sélecteur vide** | — | *non documentée* | sans objet |
| `immutable@>=4 <5` | **ERREUR DE SÉLECTEUR** | inerte par accident | *non documentée* | ❌ |

#### 🔴 « Sans objet » et « erreur de sélecteur » ne sont pas la même chose

Cette campagne exhibe quatre fois un override dont le sélecteur ne matche plus rien, et
le vocabulaire actuel du document ne distingue pas les deux causes. Il le devrait, parce
qu'elles n'appellent pas la même action.

**Sans objet** — la cible a quitté l'arbre, le sélecteur reste juste.
`tar` est parti avec `@tailwindcss/postcss` 4.3.3 (`@tailwindcss/oxide` 4.1.12 tirait
`tar ^7.4.3`, la 4.3.3 n'a plus aucune dépendance). `brace-expansion@<2` et
`js-yaml@>=4 <5` sont partis avec `@getbrevo/brevo` 6.0.3, qui emportait une chaîne
eslint 8 / glob 7 / minimatch 3. `brace-expansion@>=5 <6` avait perdu son porteur encore
avant, à la bascule oxlint du 2026-09-16.
Aucun n'est la conséquence d'une correction amont, et **toutes ces transitives reviennent
au premier paquet réinstallé**. Ne pas supprimer. C'est le précédent `@xmldom/xmldom`,
qu'il est temps d'ériger en règle.

**Erreur de sélecteur** — l'arbre a changé de majeure, le sélecteur est resté sur
l'ancienne. C'est le cas d'`immutable@>=4 <5`, et c'est le seul vrai défaut des treize.
L'arbre est passé en 5.1.9 avec `sass` 1.104.0. Or les deux advisories high
(GHSA-xvcm-6775-5m9r, GHSA-v56q-mh7h-f735) **couvrent aussi la ligne 5.x**, correctif
5.1.8. `sass` déclare `^5.1.5`, et **5.1.5, 5.1.6 et 5.1.7 sont toutes sous le correctif
et toutes dans ce caret**. L'override ne protège donc plus rien : la conformité actuelle
tient au hasard que la dernière 5.x publiée soit au-dessus du correctif.
**À corriger.**

#### ⚠️ Le banc d'essai est contredit par le lockfile sur trois verdicts

Vérifié en lecture seule sur le lockfile de la tête de branche :

| Le banc dit | Le lockfile dit |
|---|---|
| `tar` → se résout en 7.5.22 | **0 entrée `tar@`**, `pnpm why tar` vide |
| `brace-expansion@>=5 <6` → 5.0.9 | seule la ligne 2.1.4 existe |
| `hono` → 4.11.4 sans l'override | 4.13.7 seule, et les apps déclarent `^4.13.7` |

Hypothèse sur le mécanisme, à instruire : le banc retire l'override puis lance
`pnpm update <paquet> -r --depth Infinity`. Sur un paquet **absent de l'arbre**, cette
commande peut le faire entrer depuis le registre et produire un **verdict fantôme**.
Aucune suppression d'override ne devrait être décidée sur un verdict non recoupé avec
le lockfile.

#### La condition de sortie de `postcss` est enfin remplie — avec une marge nulle

Le document la donnait comme « structurellement impossible » parce que `next@16.2.6`
épinglait `postcss: 8.4.31` en exact. **`next@16.3.5` épingle désormais `8.5.23`.**
Mais 8.5.23 est *exactement* le plancher de l'advisory : le pin amont est au niveau du
correctif, pas au-dessus. À la prochaine révision à la hausse, `next` repasse
mécaniquement dessous et l'override redevient porteur du jour au lendemain — c'est le
motif « plancher repassé sous son advisory », constaté trois campagnes de suite.

#### La condition de sortie de `fast-uri` est inexécutable et doit être réécrite

Elle dit « bump des chaînes ajv ». `ajv@8.20.0`, le latest, déclare toujours `^3.0.1` :
cette condition ne sera jamais cochée. La condition réelle, celle qui s'est effectivement
réalisée, est « fast-uri maintient un backport 3.x au-dessus du plancher d'advisory,
atteignable par le caret d'ajv ». À remplacer, sinon la ligne restera barrée indéfiniment.

#### 🔴 Cinq overrides n'ont aucune condition de sortie écrite

`sharp`, `tar`, `undici`, les trois `brace-expansion` et les deux `js-yaml` n'ont qu'une
colonne « Cible CVE » héritée du tableau de juillet. C'est une violation de la règle n°2
de ce document (« Définir une condition de sortie »), et la conséquence est mécanique :
**aucun banc d'essai ne pourra jamais les cocher**. C'est la dette dormante déjà décrite
pour `immutable` — « une condition de sortie écrite n'est utile que si quelqu'un la teste ».

#### Quarantaine : trois exclusions périmées

| Exclusion | Échéance écrite | Retard | Version visée | Âge |
|---|---|---|---|---|
| `next-auth` | 2026-08-03 | **50 j** | 5.0.0-beta.32 | 63 j |
| `@auth/core` | 2026-08-03 | **50 j** | 0.41.3 | 63 j |
| `deepmerge-ts` | 2026-09-04 | **18 j** | 8.0.2 | 31 j |

Les trois conditions sont remplies : les versions ont franchi les 14 jours. Ce sont des
trous volontaires dans la mitigation supply-chain, laissés ouverts après échéance.
**Attention à ne pas confondre deux gestes sur `deepmerge-ts`** : l'exclusion de
quarantaine peut partir, mais **l'override `>=8.0.0 <9` doit rester** — `@prisma/config`
épingle toujours `deepmerge-ts: "7.1.5"` en exact, y compris dans sa ligne 8.

`next` et `@next/*` n'ont pas de date : politique permanente, ne pas y toucher.

#### Trou neuf : la ligne `js-yaml` 5.x n'est couverte par aucun override

Elle existe en amont avec une advisory (plancher 5.2.2, GHSA-pm4m-ph32-ghv5). Si un outil
tire `js-yaml` 5, rien ne le garde.

#### Corrections d'état à porter ailleurs dans ce document

- Le tableau des overrides décrit encore 15-16 entrées dont `@hono/node-server`,
  `@xmldom/xmldom` et `eslint-plugin-sonarjs>typescript`. Il n'en reste que **13**.
- Tout le dossier « mensonge de manifeste » de `@hono/node-server` est de l'**historique
  résolu** : l'override a été supprimé par #2392 le 2026-09-11, les 5 apps déclarent 2.1.1
  et le lockfile l'installe. À marquer clos, sinon le lecteur croit le piège actif.
- La ligne 26 affirme une configuration `.npmrc` (`node-linker`, `auto-install-peers`,
  `strict-peer-dependencies`). **Ce fichier n'existe pas**, ni dans git ni sur le disque.
  Ce sont les défauts de pnpm 10 qui s'appliquent.
- `pilote-ppg-auth` est décrit comme n'ayant « ni lint ni compilation ». **Faux** : il a un
  `typecheck` (`tsc --noEmit`, tsconfig strict) et 3 fichiers de tests vitest. Seul le lint
  manquait — il a été ajouté depuis.
- La ligne de backlog `chroma-js` annonce des « types officiels » embarqués en 3.x.
  **Démenti par la mesure** : `chroma-js` 3.2.0 ne livre aucun `.d.ts`, `@types/chroma-js`
  reste requis.
- Les notes sur `isomorphic-dompurify` (« ESM-only ») sont fausses pour la 4.1.0, qui est
  duale CJS/ESM ; et l'override `css-tokenizer` qu'elles mentionnent n'existe plus.

#### 🔴 Décision écrite le 2026-09-10, jamais appliquée

Le document conclut que `prisma 8.1.0-dev.2` est « à abandonner, la cible correcte est
`prisma@7.10.0` », avec le mécanisme détaillé. **`apps/kpilote-api/package.json` porte
toujours `"prisma": "8.1.0-dev.2"`**, déjà sur `dev`, jamais reverté. Le gel annoncé est
en place : `8.1.0-dev.2` étant supérieur à tout au sens semver, `pnpm outdated` ne
signalera plus jamais prisma sur cette app.
Même motif pour `@types/node`, dont le plafond `^24.13.3` n'a jamais été restauré.
**Une campagne dont les verdicts ne sont pas suivis d'effet reproduit les mêmes majors
tous les quinze jours.**

### Overrides ajoutés le 2026-09-24 — `evalite`

`evalite@1.0.0-beta.16` (devDependency de ppg, #2443) épingle `@fastify/static ^8.2.0` et
`file-type ^19.6.0`, et c'est son seul consommateur de ces deux paquets. Dependabot a ouvert
5 alertes dans l'heure :

| Override | Advisories fermées | Condition de sortie |
|---|---|---|
| `evalite>@fastify/static: >=10.1.9 <11` (relevé de `>=10.1.2` le 2026-11-24 : première version sur `glob ^14`) | GHSA-3g3m-2fjr-6pw4 et GHSA-g3hv-75wg-m249 (via `glob`), GHSA-83w8-p2f5-377r (**high**, `<=10.1.0`), GHSA-8pvw-jcv7-9cmj (`<=10.1.1`), GHSA-pr96-94w5-mx2h et GHSA-x428-ghpx-8j92 (`>=8 <=9.1.0`) | `evalite` déclare `@fastify/static >=10.1.9` |
| `evalite>file-type: >=21.3.1 <22` | GHSA-5v7r-6r5c-r473 (`>=13 <21.3.1`) | `evalite` déclare `file-type >=21.3.1` |

- **Ciblés sur le parent**, pas globaux : rien d'autre dans l'arbre ne tire ces paquets, et un
  override global ferait monter en major le premier nouveau consommateur sans qu'il le voie.
- **Deux majors forcés** (8 → 10, 19 → 21). Vérifié contre le code d'`evalite` : il n'utilise
  que `register(fastifyStatic, { root })` + `reply.sendFile` (la rupture v10 porte sur
  `setHeaders`, qu'il n'utilise pas) et `fileTypeFromBuffer` (inchangé en v21). Smoke test sur
  `createServer` : UI et `/api/server-state` servis, `/../package.json` et
  `/%2e%2e/package.json` retombent sur `index.html`, un PNG est détecté.
- **Exposition réelle faible** : serveur local lancé par `pnpm eval:dev`, jamais déployé. Les
  overrides servent à garder l'audit lisible, pas à fermer un risque de production.
- Résolution : `@fastify/static` **10.1.3** (10.1.4, du 2026-09-17, est retenue par la
  quarantaine) et `file-type` **21.3.4**. `pnpm audit` : 9 → 4, soit le socle connu
  `xlsx` + `mysql2`.
- `evalite` 1.0.0-beta.16 date du 2026-02-20 et `latest` est toujours `0.19.0` : la condition de
  sortie peut attendre longtemps. À re-tester à chaque campagne comme les autres.

### Correctif sécu du 2026-10-06 — audit 20 → 4

Hors campagne, uniquement pour fermer les advisories ouvertes (dont une **critique** : RCE dans
`next/og`, `next >=16.2.0 <16.3.6`).

| Changement | Advisories fermées | Condition de sortie |
|---|---|---|
| `next` et `@next/env` → 16.3.8 (ppg) | RCE `next/og` (critical) | — (bump direct) |
| `dompurify` → `^3.4.16` (kpilote-admin, kpilote-webapp, kpilote-ui) | 2 low `IN_PLACE` | — (bump direct) |
| `mysql2: >=3.23.1 <4` (nouveau) | auth plugin downgrade (high), zlib inflate (moderate) | `prisma` épingle `mysql2 >=3.23.1` |
| `source-map-js: >=1.2.2 <2` (nouveau) | DoS event-loop (high) | tous les parents résolvent `>=1.2.2` sans lui |
| `fast-uri@>=4 <5: >=4.1.5 <5` (nouveau) | host case + mailto injection (moderate), via `evalite>fastify` | `@fastify/ajv-compiler` résout `>=4.1.5` |
| `evalite>fastify: >=5.12.5 <6` (nouveau) | DoS (moderate) | `evalite` déclare `fastify >=5.12.5` |
| planchers relevés : `brace-expansion` 2.x → `>=2.1.7`, 5.x → `>=5.0.12`, `fast-uri` 3.x → `>=3.1.8` | 4 high + 2 moderate | inchangée |

- **`mysql2`** : l'override décrit plus haut comme « non passé au banc d'essai » est posé.
  Le driver MySQL n'est jamais chargé (projet en PostgreSQL) ; `prisma validate` et
  `prisma generate` passent avec 3.24.4.
- **Quarantaine** : `dompurify@3.4.16` (publié le 2026-09-23) et `source-map-js@1.2.2`
  (publié le 2026-09-30) sont exclus par version exacte, avec échéance.
- **Résiduel (4)**, sans version corrigée publiée : `xlsx` ×2 (kpilote-webapp, voir plus haut),
  `braces <=3.0.3` (`awilix>fast-glob>micromatch`, ppg) et `sprintf-js <=1.1.3`
  (`js-yaml-loader>js-yaml@3>argparse`, ppg).

### Correctif sécu du 2026-10-19 — high 4 → 1

Hors campagne, uniquement pour fermer les high ouvertes.

| Changement | Advisories fermées | Condition de sortie |
|---|---|---|
| `sharp` → `^0.35.5` (ppg) et override relevé à `>=0.35.5 <0.36` | librsvg CVE-2026-96889 (high, GHSA-wq5f-xc86-pv6w) | `next` (optionalDependency `sharp: ^0.35.4` en 16.3.8) déclare `>=0.35.5` |
| `xlsx` → tarball officiel SheetJS `0.20.3` (kpilote-webapp) | prototype pollution + ReDoS (2 high) | voir « Dépendances hors registre » |

- **`sharp@0.35.5`** est publiée le 2026-09-27 : hors quarantaine, aucune exclusion nécessaire.
  Seuls `sharp` et ses binaires `@img/*` bougent dans le lockfile.
- **`xlsx@0.20.3`** n'a aucune dépendance : ses 8 transitives de la `0.18.5` (`cfb`, `ssf`,
  `codepage`…) disparaissent. kpilote-webapp : lint, `tsc` et 132 tests verts, dont
  `fichierVersMatrice.test.ts` qui fabrique ses classeurs avec `XLSX.write` et les relit.
- **Résiduel (2)**, toujours sans version corrigée publiée : `braces <=3.0.3` (high,
  `awilix>fast-glob>micromatch`, ppg — `3.0.3` est la `latest`) et `sprintf-js <=1.1.3` (moderate).

### Règles pour ajouter un override

1. **Documenter la raison ici** (CVE, bug upstream, conflit de résolution), avec un lien vers l'issue/CVE.
2. **Définir une condition de sortie** : quelle version upstream ou quel upgrade rend l'override inutile.
3. À **re-tester** à chaque campagne — voir la mise en garde ci-dessous sur le protocole.
4. **Borner les planchers.** Préférer `">=1.19.13 <2"` à `">=1.19.13"`.

### 🔴 Un plancher non borné fabrique des majors — et les blanchit dans les manifestes

Un override `">=X"` ne dit pas « au moins X dans la branche courante » : il dit **« n'importe quoi ≥ X »**, major compris. Il **remplace** le range déclaré dans les apps, donc il les court-circuite.

Constaté le 2026-07-17, et le mécanisme est vicieux :

1. L'override `"@hono/node-server": ">=1.19.13"` (posé pour une CVE) autorise n'importe quel `>=1.19.13`.
2. `pnpm update` résout donc **2.0.8** — un major — alors qu'aucune app ne déclarait `^2`.
3. L'outillage de campagne réécrit ensuite la version résolue comme nouveau caret : **`"^2.0.8"` est écrit dans trois `package.json`**, par un commit étiqueté « bumps in-range ».

**L'override a fabriqué le major, et la campagne l'a blanchi dans les manifestes.** C'est le commit `8c1d0b548`. Une version antérieure de cette mise en garde affirmait « aucune app ne déclare `^2` » — c'était vrai à l'écriture, faux une heure plus tard, à cause du commit qui l'avait inspirée.

**Conséquence : on ne peut plus poser `<2` en global** — ça downgraderait les trois apps kpilote qui sont maintenant en `^2.0.8`. Il faut un **override ciblé sur le parent fautif** :

```json
"@prisma/dev>@hono/node-server": ">=1.19.13 <2"
```

**Six des huit planchers sont non bornés** : `@xmldom/xmldom`, `fast-uri`, `fast-xml-builder`, `hono`, `mermaid`, `@hono/node-server`. Seul `uuid@>=11.0.0 <11.1.1` est protégé — et c'est son *sélecteur* qui borne, pas sa valeur.

### 🔴 Un override inerte n'est pas forcément inoffensif

`fast-uri: ">=3.1.2"` est **inerte** au sens du banc d'essai (sans lui, la résolution reste conforme). Mais il n'est pas neutre pour autant : il force **4.1.0** là où `ajv@8.20.0` — le `latest` — déclare `"fast-uri": "^3.0.1"`. L'override injecte donc un **major hors du range validé par ajv**, sans aucun bénéfice sécurité (aucune advisory sur 3.1.3 ni sur 4.1.0). `fast-uri` maintient d'ailleurs une ligne 3.x exprès (dist-tag `three: 3.1.3`).

La leçon : « inerte » répond à *« puis-je le retirer sans risque ? »*, pas à *« fait-il quelque chose de nuisible ? »*. Les deux questions méritent d'être posées.

### ⚠️ `pnpm install` ne re-résout pas — les plafonds sont invisibles sans `pnpm update`

Retirer un override puis lancer `pnpm install` ne suffit pas à savoir s'il servait encore : pnpm **garde la version du lockfile** tant qu'elle satisfait les ranges des parents.

- **Planchers** (`">=X"`) : retirer l'override provoque une chute visible dès l'install. Le test naïf marche.
- **Plafonds** (`"<X"`) : la version en place satisfait toujours, **aucune montée ne se produit**, et l'override paraît inerte à tort.

Mesuré sur `terser` : retirer `"<5.47.0"` puis `pnpm install` laisse 5.46.2 (verdict « inerte », **faux**) ; ajouter `pnpm update terser -r --depth Infinity` l'envoie en 5.48.0 (verdict « porteur », **vrai**).

**Protocole correct** : retirer l'override → `pnpm install` → **`pnpm update <paquet> -r --depth Infinity`** → observer la résolution. C'est ce que fait `pnpm deps:campagne`.

## Linting : oxlint partout

**Décidé le 2026-09-10, étendu le 2026-09-16.** Les 3 apps kpilote (`kpilote-api`,
`kpilote-webapp`, `kpilote-admin`) sont passées d'ESLint à **oxlint** avec son moteur typé
`tsgolint`, puis `pilote-ppg` a suivi. `pilote-ppg-auth` n'a pas de script de lint.
`packages/kpilote-shared` et `packages/kpilote-ui` n'ont jamais eu de linter
(`prettier --check` seul), rien n'y change.

**Plus aucun workspace n'utilise ESLint.** Le verrou `typescript-eslint` / TypeScript 7 est donc
levé pour tout le monorepo.

Coût assumé côté ppg : les **189 règles sonarjs** et les **18 testing-library** n'ont pas
d'équivalent oxlint, et disparaissent. En face, ppg gagne les 23 règles typées que sa configuration
ESLint n'activait pas — elle utilisait `recommended` et non `recommendedTypeChecked`. Les 1318
violations que le nouveau jeu remonte sur le code existant sont désactivées et chiffrées dans
`apps/pilote-ppg/.oxlintrc.json`, à activer règle par règle.

### Pourquoi

Le blocage TypeScript 7 n'était pas contournable autrement. `typescript-eslint` **refuse de
démarrer** sous TS 7 faute d'API programmatique stable, et cette attente dépend de Microsoft (voir
« Pièges connus »). `tsgolint`, lui, est **bâti sur typescript-go et exige TypeScript 7.0 ou plus** :
là où typescript-eslint bute, oxlint en fait un prérequis. Son versionnage suit d'ailleurs celui du
compilateur — `oxlint-tsgolint@7.0.2001` cible **TypeScript 7.0.2**, exactement la version du dépôt.

À noter que `tsgolint` est **né chez typescript-eslint puis abandonné** (« not actively being worked
on, nor expected to be production ready », dernier commit 2025-07-13). Le fork oxc, réalisé avec
permission, est celui qui vit : 59 des 61 règles typées de typescript-eslint, activées par
`--type-aware`, stables depuis juillet 2026.

### Couverture — mesurée, pas estimée

| Bloc de règles | Actives avant | Couvertes par oxlint |
|---|---|---|
| `@typescript-eslint/recommended` | 20 | **20** |
| `recommended-type-checked-only` | 23 | **23** |
| `react-hooks` (rules-of-hooks, exhaustive-deps) | 2 | **2** |
| `no-restricted-syntax` (custom) | 1 | **0** |
| `react-refresh/only-export-components` | 1, déjà `off` | sans objet |

**45 règles sur 46.** La seule perte est `no-restricted-syntax`, qui portait deux interdictions :

- **`export default`** — récupérée à l'identique par `import/no-default-export`, supportée.
- **`new Date()` dans `model`, `commands` et `queries`** (la règle « injecter une Clock ») — **sans
  équivalent**. Vérifié au 2026-09-10 : **aucune violation dans le code actuel**, la perte est donc
  préventive et non active. Pistes de remplacement, par ordre de coût : un plugin JS oxlint (la règle
  est purement syntaxique, donc éligible — mais l'API plugin est en alpha), un test d'architecture,
  ou un grep en CI.

### Ce que la bascule a fait remonter

La catégorie `correctness` d'oxlint couvre plus que l'ancien jeu de règles. Trois trouvailles
réelles, toutes traitées :

| Trouvaille | Traitement |
|---|---|
| `require-array-sort-compare` sur `.sort()` de nombres (`upsertValeursAvancementBatch.test.ts`) | **corrigé** — bug latent : le tri était lexicographique, le test passait par chance avec 11 et 22 et aurait échoué avec 9 et 11 |
| `no-misused-spread` ×6 sur `{ ...window }` dans des stubs de test | règle désactivée **dans les tests uniquement** — idiome délibéré de `vi.stubGlobal` |
| `react/set-state-in-effect` dans `SlashCommand.tsx` | suppression **en ligne**, avec motif : la remise à zéro du sous-menu est une décision documentée dans le code, qui corrigeait un bug |

### Performances

| App | `oxlint --type-aware` |
|---|---|
| `kpilote-api` | 0,55 s |
| `kpilote-webapp` | 0,47 s |
| `kpilote-admin` | 0,45 s |

Aucune base de comparaison ESLint n'existe sur kpilote sous TS 7, puisque ESLint n'y démarre pas.
Sur `pilote-ppg`, resté en TS 5.9.3, ESLint met **43,5 s** là où oxlint met **0,09 s** en syntaxique.

### Pièges

- **`oxlint-tsgolint` doit être déclaré dans chaque app.** Le `node-linker` isolé de pnpm interdit
  les phantom deps : sans la dépendance explicite, oxlint échoue sur « Failed to find tsgolint
  executable ».
- **Quarantaine.** `oxlint@1.80.0` (2026-08-24) passe les 14 j de `minimumReleaseAge` ; les 1.81 et
  1.82 étaient encore dessous au 2026-09-10. `oxlint-tsgolint@7.0.2001` date du 2026-07-21.
- **Épingler `oxlint-tsgolint` en `~`, pas en `^`.** Son numéro encode la version du compilateur
  ciblé : `7.0.2001` = TypeScript 7.0.2. Un caret autoriserait une 7.1.x alignée sur un autre
  compilateur.
- **Les deux peers d'oxlint sont optionnels** (`vite-plus`, `oxlint-tsgolint`), et aucun des deux
  paquets n'a de script d'installation : rien à ajouter à `onlyBuiltDependencies`.
- ~~Le tsconfig de `pilote-ppg` n'est pas compatible TS 7.~~ **Réglé.** Le `baseUrl` a été retiré
  et les chemins rendus relatifs, et ppg est passé en TypeScript 7.0.2 le 2026-09-16.
  **Piège rencontré au passage, qui resservira** : installer une autre version de `typescript`
  change le hash de peer-dependency de `@prisma/client`, donc pnpm résout **une autre copie
  physique** du client — jamais passée par `prisma generate`. `tsc` remonte alors des centaines de
  `Property 'X' does not exist`, qui n'ont rien à voir avec TypeScript. **Toujours relancer
  `prisma generate` après un changement de version de TypeScript** avant de conclure quoi que ce
  soit sur une incompatibilité.
- **La CI n'a pas bougé** : les jobs appellent `pnpm lint` via `APP_PACKAGE`, tout le changement
  tient dans les scripts des `package.json`.

## 🔴 Le périmètre « kpilote seulement » était une illusion

**Élargi à tout le monorepo le 2026-09-10.** `FILTRES_CAMPAGNE` (ex-`FILTRES_KPILOTE`) couvre
désormais les **7 workspaces npm** : les 5 kpilote, plus `@pilote/ppg` et `pilote-ppg-auth`.

Le découpage ne tenait pas, parce que **le `pnpm-lock.yaml` est partagé**. Deux incidents l'ont
démontré, le second de façon spectaculaire :

1. **`pilote-ppg-auth` n'était bumpé par personne** — ni par l'outil, ni à la main. Il a porté un
   `hono` vulnérable pendant des mois. Constat déjà écrit dans ce document au 2026-07-17, jamais
   corrigé depuis.
2. **Le bump tiptap du 2026-09-10, pourtant « kpilote only », a cassé le `tsc` de `pilote-ppg`**
   — 17 erreurs, toute la barre d'outils de l'éditeur riche. `@tiptap/starter-kit` déclare des
   **carets** sur ses paquets frères : dès que la 3.30.5 entre quelque part dans le monorepo, le
   starter-kit de ppg s'y résout alors que ppg garde son `core` en 3.29.2. Deux `@tiptap/core`
   dans un seul programme `tsc`.

**Les pins exacts des dépendances directes ne protègent pas de ça** : ils n'atteignent pas les
carets internes des paquets tiers. C'est la même famille que l'incident zod du 2026-08-25 — une
dépendance qu'on ne voit pas parce qu'elle n'est pas déclarée directement.

Conséquences pour l'outillage :

| Point | Traitement |
|---|---|
| `pilote-ppg-auth` n'a **pas** de script `lint` | nouvelle liste `APPS_LINTEES` qui l'exclut ; son `typecheck` est déjà couvert par l'oracle rapide |
| `ppg` épuise la pile de Node sur `tsc` | invocation par `node --stack-size=8000`, car `--stack-size` est **refusé dans `NODE_OPTIONS`** |
| `ppg` a `incremental: true` | purge du `.tsbuildinfo` avant chaque `tsc` — sans quoi le cache survit d'un commit à l'autre et rend un **vert faux** (mesuré) |
| les tests de `ppg` attaquent une vraie base | nouvelle sonde `verifierBaseTestPpgAccessible()` sur le **port 7433** de son `.env.test`, en préalable, au même titre que la base de dev |

**Nouveau prérequis pour lancer une campagne** : la base de dev (5434) **et** la base de test de
ppg (7433) doivent être levées. Le moteur les sonde et s'arrête avec un message clair, sans jamais
toucher aux conteneurs.
## 🔭 Prisma 8 : à faire dès la sortie de la stable

**Décision prise le 2026-09-11 : on passe à Prisma 8 dès que la stable est publiée**, pas avant.

### Pourquoi pas maintenant

`prisma@latest` pointe sur une **release candidate** (`8.0.0-rc.13` au 2026-09-10), et
`@prisma/client` n'a **aucune version 8 stable** : six 8.x publiées, toutes des préversions. Or
c'est ce paquet-là que le code importe. Adopter la CLI 8 aujourd'hui donnerait une CLI en RC face à
un client en 7.10.0, exactement le désalignement que la CLI signale elle-même par un avertissement à
chaque `prisma generate`.

> 🔴 **Ne jamais suivre `prisma@latest` aveuglément.** La balise pointe sur une préversion, et le
> moteur de campagne, qui lit `info.latest` verbatim, a proposé `8.1.0-dev.2` — un build de
> développement **qu'aucune balise ne référence**, et qui n'est même pas Prisma 8 mais la CLI 7.10.0
> renumérotée. Pire, au sens semver `8.1.0-dev.2 > 8.0.0` : une fois ce pin en place,
> `pnpm outdated` n'aurait **plus jamais** signalé prisma, pas même à la GA. Le dépôt se serait
> gelé sur un build de développement en se croyant à jour.

### Condition de sortie, vérifiable en une commande

```
npm view @prisma/client dist-tags.latest    # doit rendre une 8.x SANS suffixe de préversion
```

Tant que cette commande rend une `7.x` ou une version contenant un tiret, **on ne bouge pas**.

### Ce qu'il faudra traiter le jour venu

| Point | Détail |
|---|---|
| `count` passe de `number` à `bigint` | annoncé dans la RC. **33 sites d'appel** `count`/`aggregate`/`groupBy`/`_count` dans `apps/kpilote-api/src`. Toute comparaison d'égalité ou arithmétique sur un agrégat casse silencieusement (`count === 2` est faux quand `count` vaut `2n`) |
| `sum()` et `avg()` sous PostgreSQL | `sum()` sur entiers s'élargit en `bigint`, `avg()` rend des chaînes décimales exactes |
| CLI ré-architecturée | `@prisma/cli-engine`, `@prisma/orm-toolchain`, `@prisma/compute-sdk` remplacent la structure actuelle |
| `engines.node` | la RC exige `>=22.18.0` — compatible avec le 24.22.1 du projet, mais c'est un changement de socle |
| Guide de migration | **inexistant au 2026-09-10** (404 sur la page d'upgrade 7 → 8). Attendre qu'il soit publié |
| `prisma-client-js` | annoncé pour **disparaître** en 8.x. `ppg` l'utilise encore (306 imports `@prisma/client`). La bascule vers le generator `prisma-client`, déjà en place sur `kpilote-api`, doit être faite **avant** ce major |
| `mysql2` | Prisma l'épingle à l'exact et traîne 2 advisories inatteignables. Vérifier si la 8 relève ce pin |

### Ordre de travail recommandé

1. **Avant la 8** : migrer `ppg` du generator `prisma-client-js` vers `prisma-client` — chemin de
   sortie, 306 imports, format de module, tracing Next. C'est un ticket à part entière.
2. **À la GA** : bumper `prisma` et `@prisma/client` **ensemble**, jamais l'un sans l'autre.
3. **Immédiatement après** : balayer les 33 sites d'agrégat pour les `bigint`, puis rejouer les
   migrations et les suites de tests sur vraie base — c'est le seul oracle qui voie ce major.

## Campagne d'upgrade : procédure type

**Périmètre : tout le monorepo, et la campagne est outillée.** `pnpm deps:campagne` (ou le skill `/deps-campagne`)
fait tout ce qui suit automatiquement — snapshot, branche, commits atomiques, oracle après chacun,
banc d'essai des overrides (15 au 2026-08-25), et un `report.json`. Compter ~40-60 min non surveillées. Voir
`docs/superpowers/specs/2026-07-17-campagne-deps-ia-design.md`. La procédure manuelle ci-dessous
reste la référence pour `pilote-ppg`, hors périmètre de l'outil.

1. `pnpm outdated` + `pnpm audit` → snapshot du point de départ.
2. **Lot 1 — sécu + patches** : `pnpm update` pour tous les bumps in-range, puis `pnpm audit --fix` (sans `--force`). Vérifier `pnpm audit` → 0 vulns idéalement.
3. **Lot 2 — majors low-risk** : dev deps principalement (lint plugins, test utils, type-only). PR séparée.
4. **Lot 3+ — majors breaking** : un package (ou un groupe couplé) par PR. Toujours lancer `pnpm lint` + `pnpm test` + `pnpm test:e2e` sur chaque.
5. **Vérifier les overrides** : retirer l'override → `pnpm install` → **`pnpm update <paquet> -r --depth Infinity`** → observer la résolution. **Ne pas se contenter de `pnpm install`** : il ne re-résout pas, et masque tout plafond (voir la mise en garde plus haut). Si le paquet se résout de lui-même dans le range de l'override → supprimer.
6. **Mettre à jour ce document** avec les nouvelles décisions.

### 🔴 `pnpm outdated` ne voit pas les `peerDependencies` — et zod estampille sa version dans ses types

**Le mode d'échec le plus coûteux trouvé le 2026-07-17**, et il se reproduira à chaque campagne tant qu'il n'est pas outillé.

`packages/kpilote-shared` déclare `zod` en **`peerDependencies`**. `pnpm outdated` ne remonte **pas** les peers, donc la campagne ne l'a jamais vu : elle a bumpé zod en `^4.4.3` dans les 3 apps et laissé shared en `^4.3.6`.

Deux zod physiques coexistent alors dans le même programme `tsc` — et `kpilote-shared` exporte du **TS source brut** (`"types": "./src/*.ts"`), donc le `tsc` des apps compile ses sources, dont l'`import { z } from 'zod'` résout en 4.3.6.

**Or zod estampille ses schémas avec sa propre version, en type littéral :**

```ts
interface _$ZodTypeInternals { version: typeof version }
// 4.3.6 -> { major: 4; minor: 3; patch: number }
// 4.4.3 -> { major: 4; minor: 4; patch: number }
```

`minor` est un **littéral** : tout schéma 4.3.6 devient structurellement non-assignable aux types 4.4.3. `patch` est un `number`, donc les patches passent — **les minors, non**. Résultat : **138 erreurs sur `kpilote-api`, 21 sur `kpilote-admin`**, dont le fameux `Property 'openapi' does not exist`. `.openapi()` fonctionne très bien : ce sont les schémas importés de shared qui ne l'ont pas.

**Invariant à tenir : un seul minor de zod par programme `tsc`.** Concrètement, toute dep en `peerDependencies` d'un package workspace qui exporte du TS source doit être bumpée **en même temps** que les apps qui la consomment.

**Ne pas** poser d'override zod global : `apps/pilote-ppg` est en zod `^3.21.4`, un override racine le casserait. Si override il faut, le scoper : `"@pilote/kpilote-shared>zod"`.

### Attention : `tsc --noEmit` est le meilleur oracle, pas les tests

Sur un codebase TypeScript, c'est `tsc` qui attrape la majorité des breaking changes d'un upgrade (signature changée, export retiré, type modifié). Les tests ne couvrent que les chemins écrits. `kpilote-admin` a **3 fichiers de test** seulement (centre d'aide) : sa couverture runtime est marginale, mais elle n'est pas nulle — l'affirmation « aucun test » était fausse et faussait les verdicts d'outillage de test.

Illustration du 2026-07-17 : le seul lot in-range (aucun major) a produit **138 erreurs tsc sur kpilote-api et 21 sur kpilote-admin** — `.openapi()` disparu de zod, suite au bump `zod 4.3.6 → 4.4.3` et/ou `@hono/zod-openapi 1.3.0 → 1.4.0`. Un `pnpm update` mergé sans passer `tsc` aurait cassé l'API.

### Pièges connus

- **`@hono/zod-openapi@1.5.2` publie un `.d.ts` cassé** (et c'est `minimumReleaseAge` qui a fait
  atterrir la campagne dessus). Son `dist/index.d.mts:259` contient `import z = zodModule.z;`
  alors que `zodModule` n'est **jamais importé** — `z` prend donc le *type d'erreur* intrinsèque
  de TypeScript. `skipLibCheck: true` masque le diagnostic mais **pas** le type cassé : `tsc`
  reste vert, tandis que les règles `@typescript-eslint/no-unsafe-*` le détectent (le libellé
  « on a type that cannot be resolved », par opposition à « on an any value », **est** la
  signature du type d'erreur). Symptôme : **563 erreurs de lint** sur `kpilote-api` avec un
  `tsc` vert. Amont : [honojs/middleware#2078](https://github.com/honojs/middleware/issues/2078),
  corrigé en **1.5.3** (PR #2084, revert de #2069). Seule la 1.5.2 est touchée — 1.4.0, 1.5.0,
  1.5.1, 1.5.3, 1.6.0 et 1.6.1 sont saines.
  **Pourquoi la campagne l'a choisie** : `minimumReleaseAge` (14 j) rejetait 1.5.3, qui avait
  11 jours (`ERR_PNPM_NO_MATURE_MATCHING_VERSION`). Le garde-fou de quarantaine a donc forcé le
  choix de la seule version défectueuse. **Leçon générale : quand un bump in-range casse quelque
  chose, vérifier si une version plus récente et déjà corrigée est simplement bloquée par la
  quarantaine.** Ne **pas** désactiver `skipLibCheck` (masque ≠ cause, et fait apparaître
  428 lignes de diagnostics dans les `.d.ts` tiers) ni les règles `no-unsafe-*`.
- **`@types/node` doit suivre la majeure du runtime déclaré dans `engines`, pas le `latest` npm.**
  Un décalage *en retard* (ex. `^22` face à Node 24, cas de `pilote-ppg`) ne produit que des faux
  négatifs : bruyants, corrigibles. Un décalage *en avance* produit des **faux positifs
  silencieux** — `tsc` valide un symbole que le runtime n'a pas, et ça casse en prod. Mesuré au
  2026-08-25 : sous `@types/node@26` avec Node 24.9.0, `AsyncLocalStorage.withScope()`
  (`@since v25.9.0`) compile alors que `typeof storage.withScope === 'undefined'` à l'exécution —
  or `AsyncLocalStorage` est instancié dans `framework/persistence/dbStore.ts:7` et
  `framework/auth/userContext.ts:24`. 161 marqueurs `@since v25/v26` dans les typings 26.2.0.
- **`typescript-eslint` ne supporte pas encore TypeScript 7** — ⚠️ **ne concerne plus aucun
  workspace depuis le 2026-09-16** : `pilote-ppg` est passé à oxlint à son tour, et
  `pilote-ppg-auth` n'a pas de lint. Conservé pour mémoire, et parce que le raisonnement resservira
  si quelqu'un veut réintroduire ESLint quelque part. TS 7 est le portage natif Go : le
  paquet npm n'expose plus l'API programmatique (`exports` réduit à `./lib/version.cjs`, ni
  `tsserver` ni `lsp` dans le paquet, donc l'impact touche aussi l'IDE). Une API existe sous
  `./unstable/*`, non stabilisée. `typescript-eslint` déclare un peer `>=4.8.4 <6.1.0` et lève
  désormais une erreur explicite — « typescript-eslint does not support TS 7.0 » — plutôt qu'un
  crash d'API.
  **Amont, corrigé le 2026-09-10** : la référence donnée jusqu'ici, `typescript-eslint#12518`
  **closed / not_planned**, est un **doublon ouvert et fermé en 38 minutes**, étiqueté `duplicate`.
  L'issue qui fait foi est
  [typescript-eslint#10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940) —
  **OPEN**, étiquetée `blocked by external API`, verrouillée par un mainteneur. La nuance compte :
  le support est **en attente d'une API amont stable**, pas abandonné.
  ~~Conséquence : ne pas « aligner » les 3 apps kpilote sur TS 7, leur lint casserait
  immédiatement.~~ **Périmé.** Cette conclusion valait tant que les apps kpilote étaient sur
  ESLint. Depuis leur passage à oxlint, elles sont en **TypeScript 7.0.2**, et `pilote-ppg` les a
  rejointes le 2026-09-16. Les 7 workspaces sont désormais alignés.
  **Condition de sortie exécutable** : `pnpm view typescript-eslint peerDependencies` ne mentionne
  plus `<6.1.0`. Signal amont à surveiller : la publication de **TypeScript 7.1**, qui doit apporter
  l'API stable (aujourd'hui en builds `next`).
  Un **mode side-by-side** est documenté par l'amont (installer TS 6 sous la clé `typescript` pour
  satisfaire le peer, TS 7 sous une clé aliasée ; `@typescript/typescript6@6.0.2` expose l'API
  complète). Le monorepo fait déjà tourner deux TypeScript côte à côte. **Non testé ici** : le
  binaire `tsc` sous pnpm avec une clé aliasée, et la divergence entre le checker qui juge le lint
  et celui qui compile.
- **Phantom deps** : pnpm en mode `node-linker=isolated` refuse toute dépendance non déclarée. Si un `Cannot find module X` apparaît après upgrade, la solution est **toujours** d'ajouter `X` explicitement via `pnpm add` / `pnpm add -D`. Ne **pas** utiliser `public-hoist-pattern[]` pour contourner (cf. ADR / PRD migration npm→pnpm).
- **Build scripts ignorés** : pnpm 10 ignore par défaut tous les `postinstall`. Toute nouvelle dep avec build natif (Prisma, sharp, esbuild, tree-sitter…) doit être ajoutée à `pnpm.onlyBuiltDependencies` dans `package.json`, sinon binaires manquants à l'exécution.
- **`@faker-js/faker` install parfois corrompu** : après plusieurs installs successifs, `node_modules/@faker-js/faker/dist/types/locale/` peut contenir seulement une partie des `.d.ts`. Symptôme : `TS7016: Could not find a declaration file for module '@faker-js/faker/locale/fr'`. Fix : `rm -rf node_modules && pnpm install`.
- **`@keycloak/keycloak-admin-client 26.6.0`** : prepare script cassé (`pnpm wireit` non disponible). Rester en `26.5.6` (à re-tester maintenant qu'on est sur pnpm).
- **`swagger-ui-react`** pull un `react-inspector` qui a un peer dep `react ^16 || ^17 || ^18`. On est en React 19 → warnings peer tolérables (`strict-peer-dependencies=false` dans `.npmrc`), à surveiller.

## Verrous de configuration à revoir à chaque bump

| Verrou | Raison | Condition de sortie |
|---|---|---|
| `experimental.turbopackSharedRuntime: false` (`apps/pilote-ppg/next.config.js`), posé le 2026-10-29 | Next 16.4 inline par défaut un bootstrap Turbopack dans le HTML. Les 7 pages pré-rendues au build (403, 404, 500, 503, accessibilité, mentions légales, données personnelles) le portent avec `nonce=""` : aucune requête n'existe au build, donc aucun nonce. La CSP de `proxy.ts` le bloque, la page ne s'hydrate pas — et sur les pages rendues à la requête aussi, le nonce n'étant passé qu'à `<NextScript>`. Constaté après la campagne du 2026-10-29 : env de dev figé après login. | Une version de Next qui pose le nonce de la requête sur le bootstrap des pages pré-rendues en Pages Router. L'issue amont [#99800](https://github.com/vercel/next.js/issues/99800) est close mais ne couvre que l'App Router (`cacheComponents`) : **toujours cassé en 16.4.3**. Vérifier par `next build` puis lecture de `.next/server/pages/404.html` : aucun `globalThis["TURBOPACK"]` inline sans nonce. L'option étant `experimental`, elle peut aussi disparaître : la vérifier à chaque bump de `next`. |

**Ni la CI ni les E2E ne voient ce type de régression** : ils tournent sur `next dev`, où `proxy.ts`
sert une CSP permissive (`'unsafe-inline'`). Après tout bump de `next` ou `react`, rejouer en local
`next build` + serveur standalone, et vérifier qu'aucun `<script>` inline n'est servi sans nonce.

## Packages à surveiller pour les prochaines itérations

> **Ce tableau a dérivé.** Trois de ses lignes ont été démenties par la campagne du 2026-07-17, qui les a mesurées au lieu de les estimer. Une ligne « à surveiller » que personne ne réévalue devient une superstition — c'est exactement ce que `pnpm deps:campagne` sert à éviter. Les verdicts mesurés sont notés en regard.

| Package | Verdict mesuré le 2026-07-17 |
|---|---|
| `eslint` 9 → 10 | ✅ **Passe.** Coût réel : **1 erreur, 1 ligne** (`no-useless-assignment` sur `kpilote-webapp/src/auth.ts:90`, un vrai positif). Baseline vs ESLint 9 : 287 fichiers lintés, 0 message nouveau ailleurs. Tous les plugins autorisent `^10` (`react-hooks@7.1.1` explicitement). Le blocage `eslint-plugin-react` **ne concerne que ppg**, qui reste en 9 — les deux majors cohabitent sans conflit. |
| `typescript` 5.9 → 6 | ✅ **Ne casse aucun code.** Avec `--ignoreDeprecations 6.0`, les compteurs d'erreurs sont *identiques* (24 / 4 / 138). Seul coût : `baseUrl` est déprécié (TS5101) sur admin et webapp → le retirer et préfixer les paths en `./src/*`. **`kpilote-api` fait déjà ça** — le pattern est validé dans le repo. |
| `dotenv` 16 → 17 | ✅ **Parsing identique**, vérifié en exécutant les deux versions sur les 5 `.env` réels. Un seul BC : `quiet` passe à `false` → log `◇ injected env (N)` sur **stdout** à chaque boot, y compris sans `.env`, y compris en prod. Pollue le flux JSON de pino. Fix : `quiet: true` / `DOTENV_CONFIG_QUIET=true`. |
| `prisma` 6 → 7 | ⚠️ La ligne dit « à faire ». **`kpilote-api` est déjà en 7.8.0.** Seul `ppg` reste en 6.2.1. |
| `zod` 3 → 4 | ⚠️ La ligne vise ppg. Les apps kpilote sont en zod 4 depuis longtemps. |

### Majors breaking qui mériteraient leur propre PR

| Package | Current → Latest | Niveau | Notes |
|---|---|---|---|
| `@prisma/client` + `prisma` | `7.10.0` → `8.x` | 🔭 **en attente de la stable** | `ppg` et `kpilote-api` sont tous deux en **7.10.0** depuis le 2026-09-11. La ligne 8.x est en release candidate et `@prisma/client` n'a aucune 8 stable. **Décision : y aller dès la GA.** Condition de sortie et plan détaillé dans « Prisma 8 : à faire dès la sortie de la stable ». |
| `zod` | `3.x` → `4.x` | 🔴 risqué | Rewrite. Impact sur tout `src/validation/` + tRPC inputs |
| `pino` + `pino-pretty` | `8 + 10` → `10 + 13` | 🟠 medium | Transport API change. À bumper ensemble |
| `superjson` | `1.x` → `2.x` | 🟠 medium | ESM-only. Risque sur Vitest/ts-node/seed |
| `isomorphic-dompurify` | `1.x` → `3.x` | 🟠 medium | ESM-only (DOMPurify 3). Supprime aussi le besoin historique d'override css-tokenizer |
| `awilix` | `12.x` → `13.x` | 🟡 medium | DI core — tester `pnpm test:server` en profondeur |
| `@faker-js/faker` | `7.x` → `10.x` | 🟠 medium | 3 majors, méthodes renommées. Impact = tests uniquement |
| `marked` | `15.x` → `18.x` | 🟡 low-medium | Renderer API modifiée |
| `dotenv` + `dotenv-cli` + `dotenv-expand` | `16 + 7 + 11` → `17 + 11 + 12` | 🟠 medium | Parser rewrite, tester tous les `.env*` |
| `pdfmake` | `0.2.x` → `0.3.x` | 🟠 medium | Pre-1.0, saut important |
| `typescript` | `5.9.3` → `7.0.2` | ✅ **fait partout** | **Débloqué le 2026-09-10 par la bascule à oxlint** (voir « Linting »), **terminé le 2026-09-16** avec le passage de `pilote-ppg`. `tsc` passe de **2,115 s à 0,403 s** sur `kpilote-api` (≈ 5,3×). Seul `pilote-ppg-auth` reste en `5.9.3` : il n'a ni lint ni compilation, rien ne l'y pousse. |
| `htmlparser2` | `8.x` → `12.x` | 🟡 low | 4 majors successifs |
| `mime` | `3.x` → `4.x` | 🟡 low | ESM-only |
| `chroma-js` | `2.x` → `3.x` | 🟡 low | Types officiels + renames |
| `csv-parse` | `5.x` → `6.x` | 🟡 low | Stream API stable, check usage |

### Stratégie recommandée pour ces majors

- ~~**Bundle 1** : ESLint 10 + plugins associés~~ — sans objet, plus aucun workspace n'utilise ESLint
- **Bundle 1** : pino + pino-pretty
- **Bundle 2** : dotenv family
- **Un par un** : Prisma 7, Zod 4, superjson 2, awilix 13, faker 10, isomorphic-dompurify 3 (chacun mérite sa PR + QA E2E)
- **Attendre** : `@hono/node-server` v2 (retirer l'override d'abord, cf. « Overrides »)

## Historique des campagnes

### Décembre 2026 (2026-12-07) — Campagne centrée sécu (PIL-2126)

Livrée en PR empilées, les vulnérabilités d'abord. Départ : **62 deps périmées, 4 majors, 13 advisories**
(1 critique, 5 high, 7 moderate) sur 7 paquets, toutes apparues depuis le 2026-11-24. La première PR ramène
l'audit à **1** (low), la troisième à **0**.

| Advisory | Exposition constatée dans le code | Fermée par |
|---|---|---|
| `cross-spawn` 7.0.6 (**critique** + 2 high), via `prisma` → `@prisma/dev` → `foreground-child` et `@ai-sdk/mcp` | Windows uniquement : la prod (Scalingo) et la CI sont sous Linux | pin 7.1.1 **par exception à la quarantaine**, échéance 2026-12-12 |
| `dompurify` 3.4.17 (high + moderate) | aucun des 3 appels à `sanitize` n'active `SAFE_FOR_TEMPLATES` | 3.5.0 (bump direct kpilote ; ppg par `isomorphic-dompurify`, resté en 4.7.0) |
| `ws` 8.22.2 (high) | aucun import de `ws` dans le code applicatif | 8.23.0 (pin ppg) |
| `minimatch` 11.0.5 (high + 2 moderate) | outillage de dev (`@hono/vite-dev-server`, evals) | plancher relevé → 11.0.9 |
| `glob` 14.0.4 (2 moderate), via `evalite` → `@fastify/static` | outillage des evals | 14.0.6 (re-résolution, `@fastify/static` déclare `^14.0.0`) |
| `terser` 5.50.0 (moderate) | outil de build | override → 5.51.4 |
| `fast-xml-parser` 5.12.0 (moderate) | `XMLValidator` jamais appelé ; seul `XMLParser`, dans `scripts/generer-cartographie.js` | 5.12.1 (pin ppg) |

**Exception à la quarantaine pour `cross-spawn`.** Décidée le 2026-12-07 : un avis critique ne reste pas
ouvert cinq jours pour attendre la maturité du correctif. Même mécanisme que `fast-uri` et `seroval` le
2026-10-29 : exclusion par nom (pnpm 10.28 ignore `paquet@version` pour une transitive) et override en pin
exact, pour que l'exclusion ne laisse passer que la 7.1.1. À défaire à partir du 2026-12-12.

**Un correctif peut ouvrir un avis.** Monter `minimatch` de 11.0.5 à 11.0.9 ferme une high et deux moderate,
et fait entrer GHSA-3924-r96c-gp9w (low, `>=11.0.6 <=11.0.9`) : aucune version mûre n'est indemne des quatre.
La 11.0.10 l'est, mûre le **2026-12-14**. Pas de seconde exception pour une low sur de l'outillage de dev : c'était la
position du 2026-12-07, revue le lendemain (voir « Exceptions à la quarantaine du 2026-12-08 »).

**🔴 Hors de la vue de l'audit : le bundle `swagger-ui` de ppg.** `apps/pilote-ppg/public/swagger-ui/swagger-ui-bundle.js`
est une copie à la main (voir plus haut, `swagger-ui-react`), qui embarque **DOMPurify 3.2.6**. Ni `pnpm audit`,
ni `pnpm outdated`, ni la quarantaine ne le voient : c'est le même angle mort qu'une dépendance hors registre,
sans la ligne qui le documente. À traiter à part.

**Re-résolutions de passage.** Poser l'override `terser` a rafraîchi quelques transitives de build dans le
lockfile (`browserslist`, `caniuse-lite`, `enhanced-resolve`, `schema-utils`, `webpack-sources`, `immutable`
5.2.1, `source-map-js` 1.2.4…) : patchs in-range, aucune dans un manifeste.

**In-range (39 paquets) et pin-minors (7), dans la deuxième PR.** `next` 16.5.0, `ai` 7.0.179, `@trpc/*` 11.29.7,
`vite` 8.3.8, `vitest` 5.1.1, `jsdom` 31.0.1 avec `isomorphic-dompurify` 4.8.0 (le « reste à faire » du 2026-11-24),
`prettier` 3.10.1, `oxlint` 1.94.0… Pin-minors : `@hono/node-server` 2.1.11, `@testing-library/user-event` 14.6.13,
`playwright-core` 1.65.1, `@next/env` 16.5.0, `tiptap` 3.35.0 (bloc complet), `echarts-for-react` 3.1.0, `portless`
0.18.1. Le moteur les a joués un par un : tsc et tests verts à chaque commit.

**Seul rouge de la campagne, corrigé en fin de PR : `prettier` 3.10.1 reformate un fichier de ppg.** Échec propre du lot in-range,
hérité par tous les commits suivants : `format:check` refuse
`src/client/components/PageAccueil/PageChantiers/ModaleRenseignerService/ModaleRenseignerService.tsx` (deux lignes de
texte JSX autour de `<br />`, repliées autrement). La 3.9.10 l'accepte tel quel : c'est le formateur qui a changé, pas
le fichier. Le moteur ne touche pas au code applicatif : ses commits restent rouges sur ce lint. Le correctif,
`prettier --write` sur ce seul fichier, a été passé à la main dans un commit à part en fin de PR (rendu identique).

**🟠 `portless` 0.18.1 exige un proxy 0.18 : relancer le sien après le merge.** Depuis la 0.18, le client écrit
`routes.json` par fichier temporaire puis renommage. Les proxys antérieurs, 0.17.0 compris, surveillent le fichier
lui-même (`fs.watch(routesPath)`) et perdent sa trace au premier renommage : leur table de routes se fige. Constaté le
2026-12-07 avec un proxy 0.15.8 resté allumé depuis octobre : la première passe d'E2E est servie, les suivantes
reçoivent un 502, le proxy routant encore vers le port de la première (prouvé par un témoin posé sur ce port, alors que
`routes.json` ne contenait plus la route). Le proxy 0.18.1 surveille le dossier et n'a pas ce défaut : établi par
lecture du code, non rejoué. Ni tsc, ni le lint, ni les tests ne voient rien, et la CI lance son propre proxy depuis le
dépôt. En pratique : un proxy lancé avant le bump doit être arrêté puis relancé en 0.18.1, sinon tout serveur démarré
ensuite répond 502, quel que soit le projet. Les deux passes d'E2E ainsi bloquées ont attendu le `globalTimeout` de
Playwright (une heure chacune) au lieu des 120 s du `webServer`, et l'une a laissé son `next dev` orphelin : cause non
établie.

**`next` 16.5.0 demande `sharp` `^0.35.6` : aligné par une seconde exception à la quarantaine.** `next` déclare
`sharp: ^0.35.6` en dépendance optionnelle (`^0.35.5` en 16.4.6). L'override racine `sharp: >=0.35.5 <0.36` réécrivait ce
range, et la 0.35.6, publiée le 2026-11-28, était sous quarantaine jusqu'au 2026-12-12 : ppg serait parti en production
avec un `sharp` sous le plancher de `next`, sans avertissement de pnpm. Trouvé par la revue de code de la pile, pas par
le moteur. Décision du 2026-12-08 : merger correctement plutôt qu'attendre. `sharp` passe en `^0.35.6` dans ppg,
l'override en pin exact `0.35.6`, avec les exclusions `sharp` et `@img/*` (échéance 2026-12-12). La 0.35.6 déclare ses
binaires `@img/*` en versions exactes (0.35.6 et libvips 1.3.5) : le motif `@img/*` ne laisse passer qu'eux. Le lockfile
ne bouge que pour `sharp` et ces binaires. Aucun avis ne vise la 0.35.5 ; la 0.35.6 corrige des fuites mémoire et monte
libvips.

**Le lot in-range fait entrer un défaut d'`awilix`.** `dev` verrouillait `awilix` 13.0.5 (`^13.0.5`) ; `pnpm update` l'a monté en
13.0.7, bump in-range noyé parmi les 39. Le parseur de signatures de la 13.0.7 lève `SyntaxError` à l'enregistrement d'une
fonction ou d'une classe dont le paramètre déstructuré finit par une propriété à valeur par défaut
(`({ db, n = 1 }) => …`) ; la 13.0.5 l'accepte (rejoué sur les versions 13.0.5, 13.0.7 et 14.0.0). Aucune des 428
entrées enregistrées n'a ce motif : le risque est latent, il se déclarerait au boot du conteneur. Corrigé par la 14.0.1,
mûre le 2026-12-10 (voir les majors). Trouvé par la revue de code de la pile, pas par le moteur.

**`next` 16.5.0 : vérifié par un build de production**, puisque la CSP de prod est invisible sous `next dev`.
`next build` puis démarrage du standalone : `/connexion` répond 200, son script inline porte le nonce de la CSP de la
requête, les scripts externes viennent de `'self'`. Les 7 pages pré-rendues ont la même structure qu'en 16.4.6 (build
de comparaison sur la branche des vulnérabilités) : aucun bootstrap Turbopack inline avec `turbopackSharedRuntime:
false`, option toujours acceptée sans avertissement.

**Constat à part, antérieur à la campagne : `404.html` vient de l'App Router.** Comme `src/app/` existe (pour
`layout.tsx` et des routes `api`), `.next/server/pages/404.html` est le `_not-found` de l'App Router et non
`src/pages/404.tsx`. Ses scripts inline (`self.__next_f.push`, 2 en 16.4.6, 5 en 16.5.0) n'ont pas de nonce. Non
vérifié : ce que reçoit un utilisateur connecté sur une URL inconnue (un visiteur non connecté est redirigé vers
`/connexion`).

**`pnpm update` a désaligné tRPC.** Le lot in-range montait `@trpc/client`, `@trpc/next` et `@trpc/server` en 11.29.7
mais laissait `@trpc/react-query` en 11.28.5, alors que sa 11.29.7 est mûre depuis le 2026-12-05 : `@trpc/next` exige
la même version exacte en peer, et pnpm ne le signale que par un avertissement. Ni tsc ni les tests ne le voient.
Aligné à la main en 11.29.7. **À contrôler à chaque campagne** : `pnpm install | grep "unmet peer"` après le lot
in-range.

**Override `terser` retiré aussitôt posé.** Le banc d'essai le dit inerte : sans lui, la résolution reste en 5.51.4.
Il n'avait servi qu'à forcer la première re-résolution, que `pnpm update terser -r --depth Infinity` ne faisait pas.

**`cross-spawn` : le pin a servi dès le premier jour.** Une 7.1.2 est sortie cinq heures après la 7.1.1 (correctif du
lancement de fichiers batch sous Windows, sans objet ici). Sans le pin, l'exclusion par nom la laissait entrer : c'est
ce que le banc d'essai constate (« sans l'override, cross-spawn se résout en 7.1.2 »).

**🔴 Premier passage du moteur aveugle sur ppg.** La base de test locale de ppg (7433) n'avait pas les deux migrations
mergées le 2026-12-02 (`utilisateur.date_acceptation_assistant`, `nouveaute.version_albert`) : 558 tests rouges sur
114 fichiers, identiques sur les 12 commits, donc aucun signal sur aucun bump. La sonde du moteur vérifie que la base
répond, pas qu'elle est à jour. Rejoué après `prisma migrate deploy` sur cette base : tests verts partout. **À ajouter
au moteur** : refuser de démarrer si `prisma migrate status` annonce des migrations en attente sur la base de test de
ppg. Second écart de la même base : `analytics_dimension` y portait 9 lignes au lieu des 11 de sa migration, appliquée
localement avant d'être complétée ; un `pnpm test:database:init` la remet d'équerre.

**Conditions de sortie des overrides porteurs, revérifiées en amont le 2026-12-07.** Aucune n'est remplie :
`@prisma/config` (7.10.1, dernière stable) épingle toujours `effect` 3.20.0 ; `@hono/vite-dev-server` est toujours en
0.26.1 (`@hono/node-server ^1.19.11`, `minimatch ^9.0.3`) ; `evalite` 1.0.0-beta.16 déclare toujours `@fastify/static
^8.2.0` et `file-type ^19.6.0`. Les 14 inertes n'ont pas été revérifiés un par un.

**Majors, dans la troisième PR.** Oracle vert sur les deux (tsc, lint et tests).

- **`@testing-library/jest-dom` 7.0.1 → 8.0.0.** `dist/` est identique octet pour octet à la 7.0.1 (diff des
  tarballs) : aucun matcher ne change, donc aucun vert faux possible. Le major ne porte que la peer `vitest >=5 <6`
  (5.1.1 ici) et la signature de l'augmentation de types `Assertion<R, T>`, dans le périmètre de tsc.
- **`awilix` 13.0.7 → 14.0.0.** Le major refond le disposal (ordre inverse, `AggregateError`, gardes d'état) : ppg
  n'appelle ni `dispose` ni `disposer`. `engines` et `exports` sont identiques à la 13.0.7 dans l'artefact publié,
  quoi qu'annonce la PR amont. Deux hypothèses portaient sur ce que ni tsc ni Vitest ne voient : le nouveau tokenizer
  de signatures face au bundle de production, et le passage de la nouvelle chaîne de build par Turbopack (awilix est
  bundlé, `bundlePagesRouterDependencies`). **Écartées par `next build` puis démarrage du standalone** : aucun
  avertissement de build nouveau, `/connexion` répond 200 (bundle de `proxy.ts`), et la route tRPC publique
  `gestionContenu.recupererMessageInformation`, qui résout son use case par le conteneur, répond 200 — donc les 395
  classes et 33 fonctions enregistrées au boot ont passé le parseur.
- **`awilix` 14.0.1, prise par exception à la quarantaine.** Elle corrige le parseur de signatures, qui lève
  `SyntaxError` à l'enregistrement quand la dernière propriété d'un paramètre déstructuré a une valeur par défaut
  (`({ db, n = 1 }) => …`), quel que soit le mode d'injection. Le major ne l'introduisait pas : le défaut est entré
  avec la 13.0.7 du lot in-range, `dev` étant en 13.0.5, indemne. Aucune des 428 entrées enregistrées n'a ce motif, mais
  trois fonctions du serveur l'ont (`albert/tools/encart.ts`, `encartChantier.ts`, `socleValeursIndicateurs.ts`) : en
  enregistrer une aurait fait tomber le boot du conteneur. Rejoué : la 14.0.1 accepte le motif, comme la 13.0.5.

**Exceptions à la quarantaine du 2026-12-08.** Décision : merger la pile tout de suite et correctement, plutôt
qu'attendre la maturité des correctifs. Trois exceptions s'ajoutent à celle de `cross-spawn`, chacune datée et bornée à
une version :

| Paquet | Pourquoi | Borne | Échéance |
|---|---|---|---|
| `sharp` 0.35.6 et ses binaires `@img/*` (deuxième PR) | plancher de `next` 16.5.0 | exclusions par nom, override en pin exact | 2026-12-12 |
| `awilix` 14.0.1 | parseur de signatures, défaut entré avec la 13.0.7 | exclusion `awilix@14.0.1` | 2026-12-10 |
| `minimatch` 11.0.10 | GHSA-3924-r96c-gp9w (low), dernier avis ouvert | exclusion `minimatch@11.0.10`, deux overrides en pin exact | 2026-12-14 |

`pnpm audit` est à **0**. `pnpm deps:quarantaine` dit toutes les exclusions justifiées et signalera chaque échéance.

**La forme `paquet@version` fonctionne dans `minimumReleaseAgeExclude`**, pour une dépendance directe (`awilix`) comme
pour une transitive épinglée par override (`minimatch`), en pnpm 10.28.2. Le constat du 2026-10-29 (« ignorée pour une
transitive ») ne s'est pas reproduit : à revérifier avant de poser une nouvelle exclusion par nom, plus large.
`cross-spawn` et `sharp` sont restés en exclusion par nom, non retestés.

**Écartés par le moteur** : `prisma` 8.1.0-dev.12 (préversion) et `evalite` 0.19.0 (rétrogradation).

**`xlsx`** : 0.20.3 reste la dernière version servie par le CDN de SheetJS (0.20.4, 0.20.5, 0.21.0 et 0.21.1 en 404).

**Suivi du 2026-11-24.** `jsdom` 31.0.1 et `isomorphic-dompurify` 4.8.0 : faits ici. `server.deps.inline` du projet
Vitest client de ppg : **toujours là**, configuration morte non supprimée. Le moteur ne propose toujours pas la
dernière stable d'un paquet dont `latest` est une préversion.

### Novembre 2026 (2026-11-24) — Campagne centrée sécu

Livrée en trois PR empilées : vulnérabilités, puis in-range et pin-minors, puis majors. Départ : **63 deps
périmées, 4 majors, 5 advisories** (1 high, 3 moderate, 1 low). La première PR suffit à arriver à **0**.

| Advisory | Fermée par |
|---|---|
| `effect` 3.20.0 (high) | override → 3.22.4 |
| `glob` 13.0.6, `minimatch` 10.2.6 (moderate, via `evalite>@fastify/static`) | plancher relevé à `>=10.1.9` → `@fastify/static` 10.1.10, `glob` 14.0.4 |
| `minimatch` 9.0.9 (moderate, via `@hono/vite-dev-server`) | override → 11.0.5 |
| `fast-xml-parser` 5.11.2 (low) | 5.12.0 |

**`prisma` (CLI) 7.10.0 → 7.10.1.** Désalignée du client, déjà en 7.10.1 : la balise `latest` de `prisma`
pointe sur une RC de la 8, que le moteur écarte **sans proposer la dernière stable de la ligne courante**.
Angle mort à connaître : pour un paquet dont `latest` est une préversion, les patchs stables ne sont jamais
proposés. La 7.10.1 épingle `mysql2` 3.24.4 et `deepmerge-ts` 8.0.2 : **les overrides `mysql2` et
`deepmerge-ts` sont retirés**, résolution re-forcée et vérifiée sans eux. Leur banc d'essai du jour les disait
porteurs parce qu'il a tourné avant l'alignement de la CLI.

**Majors.** `jsdom` 30.1.3 → 31.0.0 et `vitest-mock-extended` 5.1.1 → 6.0.0 (code publié identique à la 5.1.1
hors commentaires ; captors contrôlés par mutation). `prisma` 8 (RC) et `evalite` 0.19.0 (rétrogradation)
écartés par le moteur.

**🔴 `jsdom` n'est pas qu'une dépendance de test.** ppg l'embarque en production par `isomorphic-dompurify`
(`dependencies`, importé par `src/client/utils/strings.ts`), et un simple
bump **in-range** (4.6.0 → 4.7.0) y fait entrer jsdom 31 : les deux montent ensemble, dans la PR des majors. `jsdom`
est externalisé par Next, donc exposé au traçage standalone, que rien ne teste en CI. Vérifié sur un
`next build` copié **hors du dépôt** (dans le dépôt, la résolution remonte au `node_modules` racine et rend un
vert faux) : jsdom 31.0.0 se charge avec ses 862 modules, aucun pris hors du bundle.

- Assertions d'absence par rôle : mêmes verts avec `defaultHidden: true` (ppg client 405, webapp 240, admin 93),
  donc de vraies absences du DOM, pas un effet du nouveau moteur CSS.
- `server.deps.inline` du projet Vitest client de ppg vise cinq paquets (`@asamuzakjp/*`, `@csstools/*`) sortis
  de l'arbre avec jsdom 31 : configuration morte, 405 tests verts sans elle. À supprimer.
- 31.0.1 (perf des styles calculés) mûre le 2026-11-27 ; `isomorphic-dompurify` 4.8.0 l'exige, mûre le 2026-12-02.

**Rouge ppg hérité de `dev`.** `evals/3-scenarios/mondeTerritorial.integration.test.ts` échouait sur tous les
commits du moteur, sans aucun bump : il n'avait pas suivi #2734 (PIL-2028). Corrigé par #2740.

**Base de test kpilote-api partagée.** Les bases locales portaient des migrations d'autres branches, et le
`globalSetup` des tests joue `migrate deploy` : rejouer l'oracle sur une base dédiée (`DATABASE_URL`).

**Moteur.** La sonde de la base de test ppg utilisait encore `dotenv -e`, syntaxe de `dotenv-cli` retirée par
#2695 : corrigée en `dotenv run -f`.

**`xlsx`** : 0.20.3 reste la dernière version servie par le CDN de SheetJS (0.20.4, 0.20.5 et 0.21.0 en 404).

### Novembre 2026 (2026-11-16) — Campagne centrée sécu

Branche `deps/campagne-2026-11-16`. Départ : **58 deps périmées, 5 majors, 11 advisories**
(0 critical, 0 high, 9 moderate, 2 low).

| Étape | Advisories |
|---|---|
| départ, sur `dev` | 11 |
| lot in-range (39 paquets) + 5 pin-minors | 6 — `hono` 4.13.13 → 4.13.16 ferme ses 5 advisories |
| `@hono/node-server` 2.1.5 → 2.1.6, sous exclusion d'un jour | **4** |

**Les majors (`@hookform/resolvers` 7, `dotenv` 18, `msw` 3, `evalite`) ne fermaient aucune advisory**
et ont été retirés sur décision explicite. `msw` 3 casse toujours le `tsc` de kpilote-webapp
(`onUnhandledRequest`). `evalite` n'était pas un major mais une **rétrogradation** (1.0.0-beta.16 →
0.19.0, son `latest`) qui cassait le `tsc` de ppg (`viteConfig`) : le moteur écarte désormais ces cibles.

**Quarantaine.** `seroval` et `fast-uri`, échus le 2026-11-01 et le 2026-11-02 et mûrs, sont retirés ; les
trois overrides repassent en plancher (`>=1.6.11 <2`, `>=3.1.9 <4`, `>=4.2.3 <5`), résolution inchangée.
Le banc d'essai avait jugé `seroval` porteur (« 1.8.1 sans lui ») : verdict biaisé, il a tourné avec
l'exclusion encore active, seule raison pour laquelle la 1.8.1 (2026-11-11) était visible.
`@hono/node-server@2.1.6` entre en exclusion **par version exacte** (acceptée ici, l'instance transitive
étant elle-même forcée par override), échéance le jour même : à retirer juste après le merge.

**Résiduel (4)**, aucun en production :

- `glob` 13.0.6 et `minimatch` 10.2.6 via `evalite>@fastify/static` 10.1.8 (ppg, outillage des evals).
  `@fastify/static` 10.1.9 passe à `glob ^14` mais n'est mûre que le **2026-11-18** : relever alors
  l'override `evalite>@fastify/static` à `>=10.1.9 <11`.
- `minimatch` 9.0.9 via `@hono/vite-dev-server` 0.26.1 (serveur de dev), qui exige `^9.0.3` ; correctif
  seulement en 11.0.1. Même condition de sortie que l'override `@hono/node-server@<2`.
- `fast-xml-parser` 5.11.2 (ppg, low, pin exact) : 5.12.0 mûre le **2026-11-17**.

**Faux rouge des tests ppg le lundi matin.** `ProduireRapportsHebdomadairesUseCase` échoue chaque lundi
entre 00:00 et 10:00 (Paris) : la période commence le lundi à 09:00:01 et les données du test datent de
`Date.now() - 1h`. Tous les commits du moteur (09:43–09:52) en ont hérité ; l'oracle rejoué à 10:24 est vert.

**Défauts du moteur corrigés** : cibles inférieures à la version courante écartées
(`retrogradationsEcartees`) ; refus de démarrer sous un autre Node que `engines.node`, dont
l'avertissement pnpm corrompait le JSON de `pnpm outdated`.

**Suivi de la campagne du 2026-10-29** : rien du « Reste à faire » n'avait été appliqué. Exclusions
`seroval`/`fast-uri` retirées ici avec deux semaines de retard ; `msw` 3, `dotenv` 18 et le nettoyage des
quatre overrides sans objet (`brace-expansion@<2`, `immutable@>=4 <5`, `js-yaml@>=4 <5`, `tar@>=7 <8`,
troisième campagne de suite) sont traités dans des PR empilées sur celle-ci.

**Overrides sans objet supprimés** : `brace-expansion@<2`, `immutable@>=4 <5`, `js-yaml@>=4 <5` (aucune
version de l'arbre dans le sélecteur) et `tar@>=7 <8` (`tar` absent de l'arbre). Preuve : leur retrait ne
change que la section `overrides:` du lockfile, aucune résolution ne bouge. Si une nouvelle dépendance
réintroduit l'une de ces lignes, l'audit le dira : le plancher se repose alors en connaissance de cause.

**`msw` 2.15 → 3.0.3** (kpilote-webapp, tests uniquement) : seul changement requis, `onUnhandledRequest`
renommé `onUnhandledFrame` (`vitest.setup.ts`). Vérifié qu'une requête sans handler échoue toujours
(`[MSW] Cannot bypass a request when using the "error" strategy`). Les changements silencieux de la 3.0
(cookies plus gérés en Node, plus de patch de `setTimeout` sous fake timers) ne touchent aucun test :
aucun handler ne lit de cookie, et le seul `useFakeTimers` (`session.test.ts`, `Date` seul) ne passe pas
par MSW.

**`dotenv` 17.4.2 → 18.0.9** (kpilote-api, kpilote-admin, kpilote-webapp, ppg). La 18.0.10 (correctif de
`dotenv.parse` sous Vite) n'était pas mûre. Ce que `tsc` ne voyait pas :

- **🔴 La 18 livre un binaire `dotenv`, qui remplaçait celui de `dotenv-cli` dans ppg.** `test:database:init`
  (joué par `testAndLint.yml`), `test:e2e:database:init` et `test:e2e:server` appelaient `dotenv --no-expand
  -e <fichier> --` : le nouveau CLI n'a ni `-e` ni `--no-expand`, il affiche son aide et sort en 1. Les trois
  scripts passent à `dotenv run -f <fichier> --` et `dotenv-cli` est retiré. Vérifié : l'environnement
  injecté est identique variable par variable pour `.env.test` et `.env.e2e` (dotenv seul n'expanse pas, ce
  qui équivaut à `--no-expand`), et `test:database:init` cible bien `localhost:7433`.
- `DOTENV_CONFIG_PATH` reste honoré par `import 'dotenv/config'` (repli documenté) : `pnpm eval` et
  `prisma generate` lisent toujours `.env.test`. Vérifié : port 7433 avec la variable, 5432 sans.
- Le message `◇ injected env` passe de stdout à stderr : il ne pollue plus le flux JSON de pino.
- Préchargement (`node -r dotenv/config`) et `.env.vault` supprimés : aucun usage dans le dépôt.

**`@hookform/resolvers` 5.9.2 → 7.0.1** (kpilote-admin, kpilote-webapp, ppg). Les deux majors ne cassent que
les resolvers `effect-ts` (6.0, Effect v4) et `typebox` (7.0, paquet `typebox` 1.x) ; le dépôt n'importe que
`zodResolver` (33 imports). Vérifié : le dossier `zod/` est intact entre v5.9.2 et v7.0.1 (diff GitHub), peers
`zod` et `react-hook-form` inchangés.

### Octobre 2026 (2026-10-29) — Campagne centrée sécu

Branche `deps/campagne-2026-10-29`. Départ : **85 deps périmées, 3 majors, 54 advisories**
(3 critical, 17 high, 25 moderate, 9 low). Objectif fixé : fermer les vulnérabilités, l'upgrade
général passe au second plan.

| Étape | Advisories |
|---|---|
| départ, sur `dev` | 54 (3 critical, 17 high) |
| lot in-range (63 paquets) | 27 (0 critical, 8 high) |
| pin-minor `@hono/node-server` → 2.1.5 | 27 (une moderate de moins) |
| `fast-uri` 3.1.9 / 4.2.3 et `seroval` 1.6.11, sous exclusion de quarantaine | 17 |
| planchers `undici` 7.30.1 / 8.12.2 | **1** |

**Le lot in-range porte tout l'effort** : `next` 16.4.3 et `dompurify` 3.4.17 ferment les trois
critical, avec `vite`, `zod`, `follow-redirects`, `sanitize-html`, `seroval` (1.6.6 → 1.6.9),
`@vitest/mocker` et `hono`. **Les trois majors (`dotenv` 18, `msw` 3, `prisma` 8.1.0-dev.9) ne
fermaient aucune advisory** et ont été retirés de la branche sur décision explicite : `msw` 3 casse
le `tsc` de kpilote-webapp (`onUnhandledRequest` disparu de `SharedOptions`), et `prisma` visait de
nouveau un build `-dev` sans dist-tag (`latest` = `8.0.0-rc.28`), comme le 2026-09-10.

**Le run du moteur était aveugle de bout en bout.** L'oracle rapide a échoué dès le premier commit
sur le `tsc` de ppg : `.next/dev/types/validator.ts` référençait des routes supprimées depuis. Cache
local, pas régression — mais l'oracle complet ne tourne que si le rapide passe, donc ni lint ni tests
n'ont tourné sur aucun commit. Rejoué à la main sur la tête de branche, il a révélé deux vraies
régressions du lot in-range, toutes deux corrigées dans la branche :

- **`vitest` 5.0.0 → 5.0.4 fait découvrir 0 fichier de test à ppg sur 420.** Le `root` d'un projet
  (`vitest.projects/*.ts`, `root: "./"`) se résout désormais depuis le dossier du fichier de config.
  Le bump est nécessaire (`@vitest/mocker` corrigé en 5.0.3) : les projets pointent maintenant
  `root: "../"`. 2436 tests verts sur 2437, l'échec restant étant un deadlock Prisma entre fichiers
  parallèles qui passe 3 fois sur 3 isolé.
- **`oxlint` 1.82 → 1.88 active `react/purity`** : 13 `new Date()` pendant le rendu dans ppg. Corrigé
  par un hook `useNow` (initialiseur paresseux de `useState`) plutôt que par désactivation de la règle.

**Quarantaine.** `dompurify@3.4.16` et `source-map-js@1.2.2`, échus, sont retirés.
`fast-uri` et `seroval` entrent en exclusion jusqu'au 2026-11-02 et 2026-11-01. **pnpm 10.28 ignore
la forme `paquet@version` pour une dépendance transitive** (`ERR_PNPM_NO_MATURE_MATCHING_VERSION`
malgré `fast-uri@4.2.3` dans la liste) : l'exclusion est donc par nom, et les overrides **épinglent
les versions exactes** pour qu'elle ne laisse passer qu'elles. Sans ce verrou, `seroval` montait en
1.7.3, publiée la veille. À l'échéance : retirer l'exclusion **et** repasser les trois overrides en
plancher (`>=3.1.9 <4`, `>=4.2.3 <5`, `>=1.6.11 <2`). Exposition réelle nulle en production :
`fast-uri` n'est tiré que par l'outillage de build (`webpack>schema-utils>ajv`) et par `evalite`,
`seroval` par la sérialisation SSR de TanStack Router, que kpilote-admin (SPA) n'utilise pas.

**`undici`** : deux planchers, `undici@>=7 <8: >=7.30.1 <8` (relevé) et `undici@>=8 <9: >=8.12.2 <9`
(nouveau, la ligne 8 de kpilote-admin et kpilote-webapp n'était couverte par rien). Correctifs publiés
le 2026-10-15, posés le jour de leur sortie de quarantaine, sans exclusion.

**Résiduel (1)** : `@hono/node-server` 1.19.17 (`serveStatic`, moderate), tiré uniquement par
`@hono/vite-dev-server` 0.26.1 (serveur de dev Vite) qui exige `^1.19.11` ; correctif seulement en
2.1.3+. Condition de sortie : une version de `@hono/vite-dev-server` qui accepte la v2.

**`@types/mime` supprimé** de ppg : le pin-minor l'avait monté en 4.0.0, un stub déprécié (`mime` 4
livre ses types).

**Overrides au banc d'essai : 20, tous inertes.** À ne pas lire comme « tous supprimables » : ce sont
des planchers CVE, inertes parce que la résolution est passée au-dessus. Trois sélecteurs ne
s'appliquent plus à rien (`brace-expansion@<2`, `immutable@>=4 <5`, `js-yaml@>=4 <5`), et `tar@>=7 <8`
n'a plus de paquet dans l'arbre : candidats au nettoyage, à proposer hors campagne sécu. **Les verdicts
« absent » sur les trois `evalite>…` étaient faux** : le banc lisait `evalite>fastify` comme un nom de
paquet. Corrigé ; les trois sont bien présents (`fastify` 5.12.7, `@fastify/static` 10.1.6,
`file-type` 21.3.4 sous `evalite`).

**Suivi de la campagne du 2026-09-10** : `prisma` ramené à 7.10.0 ✔ ; `typescript` 7 conservé, la
raison du pin 5.9.3 (typescript-eslint) étant tombée avec le passage à oxlint ✔. Restés lettre morte :
`@types/node` 26 conservé malgré la recommandation (aucune API v25/v26 appelée à ce jour, risque
inchangé) ; `@hono/node-server` passé en v2 **sans** le test qui démarre `serve()` qui la
conditionnait — **ajouté dans cette campagne** pour le proxy `/api` de kpilote-admin (vrai `serve()`
devant un faux amont servi par `serve()` : corps JSON de 1000 lignes relayé à l'octet près, DELETE sans
corps relayé vide). Côté kpilote-api, une route servie par `serve()` ne voit pas les fixtures de
`integrationTest` (transaction portée par le contexte asynchrone du test) : le même adaptateur 2.1.5
y reste couvert par le test de l'admin, pas par un test propre ; `"types": ["node"]` (kpilote-api)
et `vite/client` (kpilote-ui) non ajoutés.

**Défauts du moteur corrigés dans la branche** : clés `parent>enfant` au banc d'essai ; exclusions
`paquet@version` toujours « version publiée inconnue » et section `overrides:` du lockfile lue comme
une version ; types `.next` de ppg purgés avant `tsc` ; cibles en préversion écartées et portées au
rapport (`preversionsEcartees`) au lieu d'être bumpées.

### Septembre 2026 (2026-09-10) — Campagne d'upgrade

Branche `deps/campagne-2026-09-10`. Départ : **40 deps périmées, 4 majors, 28 advisories**
(14 high, 14 moderate, 0 critical). 8 commits.

**Le lot in-range est vert** — oracle rapide **et** complet, ce qui n'était pas arrivé depuis
longtemps : en août le lint échouait dès le premier commit et aucun test n'avait tourné de toute la
campagne. 26 paquets bougés, dont `eslint` 10.8.1 → 10.9.1, `@hono/zod-openapi` 1.5.3 → 1.6.1,
`hono` 4.13.1 → 4.13.5, `ai` 7.0.59 → 7.0.83, `vitest` 4.1.10 → 4.1.11.
Deux pin-minors verts également : `@prisma/client` → 7.10.0 et le bloc `@tiptap/*` → 3.30.5.

**Les quatre majors visaient tous une mauvaise cible.** Voir « Le moteur de campagne ne connaît pas
la notion de décision délibérée » ci-dessus pour le mécanisme commun.

| Major | Oracle | Verdict |
|---|---|---|
| `@hono/node-server` 1.19.17 → 2.1.1 | rapide ✅ complet ✅ | 🔴 **Vert sans valeur.** L'override `<2` est toujours là : les 3 manifestes disent `2.1.1`, le lockfile n'a que `1.19.17`. Le mensonge d'août, reproduit à l'identique. |
| `@types/node` 24.13.3 → 26.4.0 | rapide ✅ complet ❌ | 🔴 **À annuler.** Bénéfice mesuré nul, coût mesuré 208 symboles en avance sur le runtime. Le rouge, lui, **n'est pas imputable au bump**. |
| `typescript` 5.9.3 → 7.0.2 | rapide ✅ complet ❌ | 🔴 **À annuler.** Casse un pin délibéré ; lint mort sur les 3 apps. Le code, lui, est prêt. |
| `prisma` 7.9.1 → 8.1.0-dev.2 | rapide ✅ complet ❌ | 🔴 **À abandonner.** La cible n'est pas Prisma 8. Le rouge est un héritage du commit TypeScript. |

**`@hono/node-server` — l'oracle est structurellement aveugle à ce paquet**, override ou pas. Aucun
test n'appelle `serve()` ni `createAdaptorServer` : les tests de routes passent par `app.request(...)`,
le dispatch fetch interne de Hono, donc **l'adaptateur n'est jamais chargé par la suite de tests**.
Aucun test n'assert un `204`, et aucun E2E ne couvre les apps kpilote. Retirer l'override sans ajouter
un test qui boote `serve()` remplacerait un vert cosmétique par un vert tout aussi vide.

Sur le fond, la v2 n'annonce que **deux** breaking changes, aucun ne concerne le projet : Node ≥ 20
(on est en 24.9.0) et le retrait de l'adaptateur `/vercel` (zéro import). La surface de types est un
sur-ensemble strict. Un diff HTTP réel a été identifié : **les réponses `204` perdent leur en-tête
`content-type`** (correction RFC 7231), sur 7 sites de `kpilote-api` ; le seul consommateur qui
branche sur le content-type traite les deux valeurs à l'identique. Le risque non levable reste la
réécriture de la lecture du corps de requête (PR amont #301, `text()`/`json()` redéfinis sur le
prototype), avec trois points d'exposition : `valeurImport/routes.ts` (`MAX_ROWS = 1000`),
`kpilote-admin/src/server/api/router.ts:55` (proxy générique faisant `req.text()` sur tout non-GET),
et `kpilote-admin/src/server/auth/router.ts` dont les `.catch(() => null)` masqueraient une erreur
d'adaptateur en simple 400.

**`@types/node` — le rouge n'est pas imputable au bump.** Les tests de `kpilote-api` ont été relancés
deux fois à la main sur ce commit exact, dont une fois avec l'environnement de l'oracle : **662 tests,
114 fichiers, tous verts**. Le payload enregistré par le moteur s'arrête sur la sortie de migration
sans une seule ligne de test en échec, et `@types/node` ne contient que des types.

Le bump touche **5 paquets, pas 3** : les deux `packages/kpilote-*` portaient aussi le plafond d'août.
Bénéfice mesuré **nul** (0 erreur `tsc` de part et d'autre, le parent direct étant vert au complet) ;
coût mesuré **208 symboles `@since v25/v26`**, contre 161 en août, dont **trois modules entiers
inexistants sous Node 24.9.0** — `node:quic`, `node:ffi`, `node:vfs`. Un `import 'node:quic'` compile
et jette `ERR_UNKNOWN_BUILTIN_MODULE` en production. Aucune API v25/v26 n'est appelée aujourd'hui
(0 occurrence sur les 5 arbres `src`). La cible utile est `24.13.4`, publiée le 2026-09-09, sans un
seul marqueur en avance, et **déjà couverte par le caret `^24.13.3`** — elle sera prise seule à la
sortie de quarantaine, le 2026-09-23.

**`typescript` — le code est prêt, l'outillage ne l'est pas, et la doc citait la mauvaise issue.**
`tsc --noEmit` sort en 0 sur les quatre projets, et le gain est réel : **2,115 s → 0,403 s** sur
`kpilote-api`, soit environ 5,3×. Mais `typescript-eslint@8.70.0`, la dernière publiée, déclare
toujours un peer `>=4.8.4 <6.1.0`, et le lint meurt sur les trois apps.

Deux changements de défaut de TS 7 sont invisibles pour `tsc` aujourd'hui mais mordront plus tard :
les `@types` ne sont plus auto-découverts (`apps/kpilote-api/tsconfig.json` n'a **pas** de champ
`types` et reste vert *par accident*, `@types/node` entrant par transitivité des imports `node:*`
alors qu'il utilise `process.env` 30 fois), et `noUncheckedSideEffectImports` est actif par défaut
(`packages/kpilote-ui/tsconfig.json:15` n'a pas `vite/client` : le premier `import './x.css'` ajouté
là casserait). **Deux améliorations gratuites, valables dès `5.9.3`.**

**`prisma` — la cible n'est pas Prisma 8.** `8.1.0-dev.2` est la CLI **7.10.0** avec un numéro
trompeur : mêmes six dépendances, même `engines`, mêmes peers, et un `@prisma/engines` qui résout
vers `@prisma/engines-version: 7.10.0-…`. La vraie lignée 8 (`8.0.0-rc.13`) est une CLI ré-architecturée
autour de `@prisma/cli-engine` et `@prisma/orm-toolchain`, encore en RC — 9 RC en 33 jours, aucune
stable, **aucun guide de migration 7 → 8 publié**. Les breaking changes annoncés pour Prisma 8
(`count` passant de `number` à `bigint`, ce qui toucherait **33 sites d'appel** dans `kpilote-api`)
sont d'ailleurs **absents** de ce build, ce qui achève de prouver qu'il n'est pas sur cette lignée.

Le désalignement CLI/client est installé et la CLI le signale elle-même par un **avertissement non
bloquant** à chaque `prisma generate` — d'où le vert de l'oracle rapide : rien ne casse, ça chuchote.
Et le vert de `tsc` ne couvre pas le client généré, dont les **44 fichiers portent `@ts-nocheck`**.

**Le vrai coût serait différé** : au sens semver `8.1.0-dev.2 > 8.0.0`, donc une fois ce pin en place
`pnpm outdated` ne signalerait **plus jamais** prisma comme périmé, pas même à la GA de 8.0.0. Le
dépôt se gèlerait sur un build de développement non balisé, silencieusement, en se croyant à jour.
Cible correcte : **`prisma@7.10.0`**, qui réaligne la CLI sur le client déjà monté.

**Correctifs appliqués sur la branche** :

| Action | Effet mesuré |
|---|---|
| 6 planchers d'overrides relevés à leur advisory | audit **18 → 12** ; 6 advisories fermées dans `ppg` et `ppg-auth` par ricochet |
| Override `@xmldom/xmldom` supprimé | sans objet depuis le retrait de Nextra ; 8 advisories high tombent avec lui |

**Vérifications** : le lot in-range et les deux pin-minors passent l'oracle **complet** (lint + tests).
Les trois majors `@types/node`, `typescript` et `prisma` laissent la branche **rouge au lint**, par
héritage du bump TypeScript — c'est voulu, le rouge est l'information. **E2E non lancés**
(`e2e.yml` est en cron) — à déclencher via `workflow_dispatch`.

### Septembre 2026 — Suppression de l'ancien centre d'aide (Nextra)

Le centre d'aide MDX servi par Nextra (route `/centre-aide-pilote-2`, submodule
`apps/pilote-ppg/src/content`) a été remplacé par le centre d'aide en base
(`/centre-aide-pilote`, édité depuis le panel admin). Retiré avec lui :

| Retrait | Détail |
|---|---|
| deps `nextra`, `nextra-theme-docs` | plus aucune route MDX |
| dep `pagefind` | index de recherche propre à Nextra ; étape retirée des scripts `build` / `build:dev` |
| dep `raw-loader` | ne servait qu'aux règles turbopack `*.pdf` / `*.ods` / `*.xlsx` des assets MDX |
| overrides `nextra>zod`, `nextra-theme-docs>zod` | plus de consommateur |
| override `mermaid: >=11.16.1 <12` | ne tenait que par la chaîne `nextra` ; `mermaid` a disparu de l'arbre (vérifié `pnpm why -r`) |
| override `linkify-it@>=5 <6` | idem, disparu de l'arbre |

`-237` paquets installés.

### Août 2026 (2026-08-25) — Campagne d'upgrade

Branche `deps/campagne-2026-08-25`. Départ : **58 deps périmées, 7 majors, 41 advisories**
(18 high, 19 moderate, 4 low, 0 critical). 12 commits atomiques.

**Le premier run a été jeté.** `FILTRES_KPILOTE` omettait `@pilote/kpilote-shared` : le
`pnpm update` montait zod dans les apps en laissant shared figé, deux minors de zod se
retrouvaient dans un seul programme `tsc`, et **160 erreurs** tombaient dès le lot in-range —
noyant tous les verdicts majors. C'est exactement le mode d'échec décrit plus haut
(« `pnpm outdated` ne voit pas les `peerDependencies` »), déjà rencontré le 2026-07-17 : il
était documenté, mais l'outillage ne le couvrait toujours pas. Corrigé, puis campagne relancée.

**Verdicts des 7 majors** (oracle = `tsc` sur les 3 apps typées ; lint et tests **jamais
atteints**, voir plus bas) :

| Major | Verdict |
|---|---|
| `@ai-sdk/openai` 3.0.93 → 4.0.37 | ⚠️ **Indissociable de `ai` 7.** La v4 émet des modèles en spec `v4` que `ai` 6 ne sait pas typer. Les deux commits forment l'unité atomique réelle. Une seule ligne d'usage (`valeurImport/helpers/albert.ts`). |
| `ai` 6.0.248 → 7.0.59 | ✅ `tsc` vert, et **répare** l'erreur ci-dessus. Les 4 chemins runtime invisibles à `tsc` (prompt système, JSON Schema, tool result, comptage de steps) ont été **vérifiés identiques à la source**, pas supposés. `system` survit en alias pur de `instructions`. |
| `@testing-library/jest-dom` 6.9.1 → 7.0.1 | ✅ **Prouvé par exécution** : 134 tests passent (webapp 106, ui 19, admin 9). v7 est un sur-ensemble strict de v6, aucun matcher retiré. |
| `jsdom` 29.1.1 → 30.0.1 | ⚠️ Tests verts, **mais `engines` incompatible** : jsdom 30 exige `^22.22.2 \|\| ^24.15.0 \|\| >=26`, le projet est pinné **24.9.0**. L'install passe (pas d'`engine-strict`), mais on est hors support déclaré. Requiert un bump Node ≥ 24.15.0. |
| `@types/node` 24.13.3 → 26.2.0 | 🔴 **À ne pas garder tel quel.** Bénéfice mesuré nul (0 erreur corrigée, aucune API v25/v26 utilisée), et introduit des faux positifs silencieux face au runtime 24.9.0. **Plafonner à `^24`.** Voir « Pièges connus ». |
| `typescript` 6.0.3 → 7.0.2 | ⚠️ **Ne concerne que `kpilote-ui`** (seul workspace bumpé, et il n'a **aucun script `tsc`**) : l'oracle a exécuté **zéro compilation TS 7**. Vérifié à la main : les 4 projets compilent en 7.0.2 (exit 0), donc le *code* est prêt. L'*outillage* ne l'est pas — voir « Pièges connus ». |
| `@hono/node-server` 1.19.17 → 2.1.0 | 🔴 **Bump cosmétique.** Les 3 manifestes annoncent `2.1.0`, le lockfile installe **1.19.17** : l'override global `<2` réécrit le specifier. Aucune entrée 2.1.0 dans le lockfile. |

**Régression lint introduite par un bump in-range** : `@hono/zod-openapi` 1.4.0 → 1.5.2 produit
**563 erreurs** de lint sur `kpilote-api` avec un `tsc` vert. Cause racine établie (`.d.ts` cassé
en amont) et détaillée dans « Pièges connus ». Passer en 1.5.3+ ramène à **2 erreurs**, elles-mêmes
auto-corrigeables (`--fix`).

> ⚠️ **Conséquence de portée : les tests n'ont tourné sur aucun commit.** L'oracle complet
> enchaîne lint → tests, et le lint échouait dès le premier commit. Les verdicts `jsdom` et
> `jest-dom` ci-dessus reposent sur des exécutions **manuelles**, faites hors oracle.

**Correctifs d'outillage** (`scripts/deps-campagne/lib/oracle.mjs`) :
- `@pilote/kpilote-shared` ajouté à `FILTRES_KPILOTE` — cause du run jeté.
- `@pilote/kpilote-admin` ajouté à `APPS_TESTEES` : il **a** des tests, contrairement à ce
  qu'affirmaient ce document et le commentaire du moteur.

**Correctifs appliqués sur la branche (2026-08-26)** — la campagne ne s'est pas arrêtée au constat :

| Action | Effet mesuré |
|---|---|
| `@hono/zod-openapi` `^1.5.2` → `^1.5.3` | lint **563 → 2** erreurs, puis **0** après nettoyage |
| Plafonnement `@types/node` à `^24.13.3` (3 apps) | supprime le décalage types/runtime ; `tsc` reste vert |
| 10 planchers d'overrides relevés à leur advisory | audit **33 → 14** ; **`pilote-ppg-auth` disparaît entièrement de l'audit** |
| Override `mermaid` réintroduit en `>=11.16.1 <12` | audit **14 → 9** (5 advisories `nextra`) |
| `@testing-library/dom` en devDep explicite (webapp, admin, ui) | la peer devenue requise en jest-dom 7 n'est plus implicite |

La 1.5.3 étant à 13 j de publication (quarantaine à 14 j), elle a été installée via un ajout
**temporaire** de `@hono/zod-openapi` à `minimumReleaseAgeExclude`, puis l'exclusion a été
retirée : `pnpm-workspace.yaml` est **net-inchangé** et le lock épingle 1.5.3, que
`--frozen-lockfile` réutilise. Fenêtre fragile très courte — 1.5.3 sort de quarantaine le
**2026-08-27**, après quoi le caret `^1.5.3` a de nouveau un repli mûr.

> Deux fichiers applicatifs ont été touchés, ce que la campagne s'interdit normalement. Les deux
> sont des conséquences directes du lint : `eslint --fix` a retiré une assertion devenue
> réellement inutile dans `collection/commands/creerCollectionCommentaire.ts` (types Prisma
> régénérés) — plus son import orphelin ; et il a **cassé** `framework/logger/sinks/database.sink.ts`
> en retirant une assertion `as object` pourtant **requise** (TS2375 sous
> `exactOptionalPropertyTypes`), restaurée avec un `eslint-disable-next-line` motivé.
> `@typescript-eslint/no-unnecessary-type-assertion` juge l'expression isolément et ne voit pas
> le contexte d'assignation : **ne pas lui faire confiance en `--fix` aveugle sur ce dépôt.**

**`deepmerge-ts` : override testé, mais volontairement NON appliqué.** C'est la dernière advisory
kpilote corrigeable (high, via `@prisma/config`). L'override `">=8.0.0 <9"` a été essayé :
`prisma generate`, chargement de `prisma.config.ts` et **662 tests** passent en 8.0.2. Mais 8.0.0
n'a que 10 j — l'appliquer exigerait un contournement de quarantaine pour une advisory
**préexistante** (déjà dans `dev`) et non atteignable depuis une requête. **À poser après le
~2026-08-30**, sans nouveau test : il est déjà validé.

**Vérifications au tip** : `pnpm lint` (eslint + tsc + prettier) **vert sur les 3 apps**.
**777 tests verts** — kpilote-api 662, webapp 106, kpilote-ui 19, admin 9 : c'est le premier run
de tests réel de cette campagne, le lint les bloquait jusque-là. `pnpm audit` : **41 → 9 advisories**
(0 critical, 5 high, 3 moderate, 1 low), dont **3 seulement côté kpilote** — `xlsx` ×2 sans
patch publié, et `deepmerge-ts` ci-dessus. **E2E non lancés** (`e2e.yml` est en cron) — à
déclencher via `workflow_dispatch`. Lockfile partagé avec `ppg` : la CI ppg tourne aussi sur la PR.

À noter pour une prochaine campagne : `pg` émet désormais un `DeprecationWarning` sur
`client.query()` appelé en concurrence, retiré en `pg@9`. Sans effet aujourd'hui, à traiter avant
ce major.

### Juillet 2026 (2026-07-27) — Campagne sécu

Menée **commit par commit** sur `deps/campagne-2026-07-27`, ciblée vulnérabilités (`pnpm audit`).
**73 → 14 advisories** : **4 → 0 critical**, **33 → 6 high**.

Contrainte structurante : `minimumReleaseAge: 20160` (14 j). Toute version patchée publiée
**après le 2026-07-13** est refusée à l'install (sauf `next`/`@next/*`, exclus). Chaque patch a
donc été vérifié contre cette fenêtre avant bump.

**Bumps directs `pilote-ppg`** :
- `axios ^1.15.2 → ^1.18.0`, `form-data ^4.0.0 → ^4.0.6`, `next ^16.2.6 → ^16.2.11` (résolu 16.2.12) — couverts par caret
- `sharp ^0.34.5 → ^0.35.0` (+ override, voir ci-dessous)
- `ws 8.18.0 → 8.21.0`
- `next-auth 5.0.0-beta.30 → 5.0.0-beta.32` — **one-shot quarantaine** (voir encadré)

**Bump direct `kpilote-webapp`** : `dompurify ^3.4.11 → ^3.4.12`.

**Overrides ajoutés / relevés** (root, bornés par ligne majeure pour ne pas collapser les consommateurs) :

| Override | Cible CVE |
|---|---|
| `sharp: >=0.35.0 <0.36` | force aussi la sharp transitive de `next` (CVE libvips) |
| `postcss: >=8.5.10 → >=8.5.18 <9` | path traversal source-map (relevé) |
| `brace-expansion@<2: >=1.1.16`, `@>=2 <3: >=2.1.2`, `@>=5 <6: >=5.0.7` | DoS expansion exponentielle |
| `undici@>=7 <8: >=7.28.0` | TLS bypass, DoS websocket, SOCKS5 routing |
| `linkify-it@>=5 <6: >=5.0.2` | ReDoS quadratique |
| `immutable@>=4 <5: >=4.3.9` | trie overflow + hash-collision DoS (ligne 4.x) |
| `js-yaml@<4: >=3.15.0`, `@>=4 <5: >=4.3.0` | merge-key CPU quadratique |
| `tar@>=7 <8: >=7.5.19` | **critical** : negative-size infinite loop + decompression DoS |
| `fast-uri@>=3 <4: >=3.1.3` | host confusion IDN (borné `<4` = range ajv, cf. mise en garde) |

**Résiduels assumés** (6 high + 6 moderate + 2 low) :
- `xlsx` (2 high, webapp) — **aucun patch npm** (SheetJS hors registre). Décision séparée : pin CDN ou remplacement.
- `immutable 3.8.3` (2 high, ppg) — ligne 3.x **sans patch**, tirée par `swagger-ui-react` via `react-immutable-proptypes@2.2.0` (peer immutable 3.x). Forcer 4.x casse swagger-ui-react. **Sortie** : swagger-ui-react lâche immutable 3.x.
- `fast-uri 3.1.4` (1 high, admin) — **bloqué quarantaine** (publié 2026-07-19). Relever `fast-uri@>=3 <4` à `>=3.1.4` après le ~2026-08-02.
- `brace-expansion 5.0.8` (1 high, **dev-only** via eslint→minimatch) — **bloqué quarantaine** (2026-07-23). Relever `@>=5 <6` à `>=5.0.8` après le ~2026-08-06.

> 🔴 **One-shot quarantaine `next-auth`.** beta.32 (+ `@auth/core@0.41.3`, épinglé par beta.32) ferme
> **3 critical + 2 high** Auth.js mais a `<14 j` (publié 2026-07-20). Installé en ajoutant
> temporairement `next-auth` + `@auth/core` à `minimumReleaseAgeExclude`, puis en **retirant**
> l'exclusion (`pnpm-workspace.yaml` net-inchangé). Le lock épingle beta.32 ; `pnpm install` et
> `--frozen-lockfile` (CI) le réutilisent **sans re-résoudre**. **Fenêtre fragile ~7 j** : ne pas
> lancer `pnpm update next-auth` ni supprimer le lock avant le ~**2026-08-03** — le pin exact
> beta.32 est non résoluble sous quarantaine et sans fallback. Après cette date, beta.32 franchit
> elle-même les 14 j et la fenêtre se referme.

**Vérifications** : `tsc --noEmit` **vert (0 erreur) sur ppg, kpilote-api, kpilote-webapp, kpilote-admin**.
E2E non lancés (cron). Lockfile partagé avec ppg → la CI ppg tourne aussi sur la PR.

### Mai 2026 — Campagne sécu

**Bumps directs** :
- `apps/pilote-ppg` : `axios ^1.12.2 → ^1.15.2`, `fast-xml-parser 5.5.9 → 5.7.3`, `@ai-sdk/devtools ^0.0.15 → ^0.0.18`, `next ^16.2.1 → ^16.2.6`
- `apps/kpilote-api` : `hono ^4.6.14 → ^4.12.18`, `@hono/node-server ^1.13.7 → ^1.19.13`
- `apps/kpilote-webapp` : `hono ^4.6.14 → ^4.12.18`, `@hono/node-server ^1.13.7 → ^1.19.13`

**Ajout d'overrides** au `package.json` racine pour les transitives profondes que `pnpm update` ne pouvait pas bumper (parents qui pinnent strict ou lockfile bloqué) : `@hono/node-server`, `@xmldom/xmldom`, `fast-uri`, `fast-xml-builder`, `hono`, `mermaid`, `postcss`, `uuid` (sur la fenêtre vuln uniquement). Voir la section "Overrides" pour le détail et les conditions de sortie.

**Résiduel** : 1 advisory non corrigeable côté lockfile (pas de version patchée disponible upstream à ce jour). Suivi hors-doc (cf. canal sécurité interne).

**Vérifications** : `pnpm lint` ✅ sur `pilote-ppg`, `kpilote-api` et `kpilote-webapp`.

**Autre** : déplacement de `DEPENDENCIES.md` vers la racine du monorepo (auparavant dans `apps/pilote-ppg/`).

### Avril 2026 — Migration npm → pnpm
- Bascule du gestionnaire de paquets : `package-lock.json` → `pnpm-lock.yaml`, pnpm 10 pinné via `packageManager`
- `.npmrc` avec `node-linker=isolated` (détection stricte des phantom deps)
- Phantom deps révélées et ajoutées explicitement : `@next/eslint-plugin-next`, `pagefind`
- `pnpm.onlyBuiltDependencies` configuré pour approuver les postinstall natifs (Prisma, sharp, esbuild, tailwind oxide, tree-sitter, unrs-resolver)
- CI migrée : `setupNodeAndPackages` composite action + `testAndLint.yml` + `e2e.yml` utilisent `pnpm/action-setup@v4` et `pnpm install --frozen-lockfile`
- Scripts shell Scalingo (`run_*_utilisateurs.sh`, `ddp_et_creation_utilisateurs.sh`) migrés `npm ci` → `pnpm install --frozen-lockfile`
- Dockerfiles webapp laissés en l'état (décision hors scope, cf. PRD migration)

### Avril 2026
- Corrige `axios` CVE SSRF critique (CVSS 10) + 16 autres high (lodash, next, vite...)
- Passe de 17 → 0 vulnérabilités `pnpm audit`
- Supprime les 4 overrides historiques
- Supprime `lodash.pick` (déprécié + CVE) → remplacé par `src/server/utils/pick.ts`
- Drop Node 18/20 des `engines`, ne garde que 24.9.0
- Ajoute `eslint-import-resolver-typescript` en direct devDep (fix lint)
- Tentative ESLint 10 → revert (bloqué par `eslint-plugin-react`)
