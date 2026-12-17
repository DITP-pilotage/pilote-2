# Pilote : monorepo pnpm

Deux familles indépendantes : **pilote-ppg** (historique, Next.js) et **kpilote** (API, webapp, back-office, packages partagés). `pilote-ppg` n'importe aucun package `@pilote/kpilote-*`, et réciproquement : ne factorise jamais de code entre les deux.

`apps/http-catcher` est un outil de poste de développement, hors des deux familles : il n'importe aucun paquet `@pilote/kpilote-*` ni code de `pilote-ppg`, et rien ne l'importe.

## Où sont les règles

Les conventions de code font foi pour toute tâche qui touche du code. Elles vivent dans `.claude/rules/` et se chargent automatiquement selon les fichiers lus ou modifiés :

| Fichier | Portée |
| --- | --- |
| `.claude/rules/kpilote-common.md` | tout `apps/kpilote-*` et `packages/kpilote-*` : nommage, lisibilité, textes de l'UI, formatage |
| `.claude/rules/kpilote-api.md` | `apps/kpilote-api` : routes, queries, commands, neverthrow, Prisma, tests |
| `.claude/rules/kpilote-react.md` | `apps/kpilote-webapp`, `apps/kpilote-admin`, `packages/kpilote-ui` : composants, hooks, data fetching |
| `.claude/rules/kpilote-webapp.md` | `apps/kpilote-webapp` uniquement |
| `.claude/rules/kpilote-admin.md` | `apps/kpilote-admin` uniquement |
| `.claude/rules/kpilote-shared.md` | `packages/kpilote-shared` : schémas zod et logique pure |

`apps/pilote-ppg` a son propre `CLAUDE.md`, chargé quand on travaille dans ce dossier.

Quand une règle contredit un document plus ancien (`.github/copilot-instructions.md`, un doc de `docs/architecture/`), la règle l'emporte.

## Valeurs et taux de progression (kpilote)

Le calcul des valeurs d'avancement, des objectifs, des taux de progression et du taux des collections est décrit dans `docs/taux-progression.md`.

- **Avant de répondre à une question ou de modifier ce domaine**, lis ce document : agrégation par la hiérarchie et par les axes, report des valeurs, objectif applicable, cible attendue, taux à la hausse et à la baisse, valeur initiale, collections, lectures par lot. Il dit aussi où vit chaque règle dans le code.
- **Toute modification d'une de ces règles met `docs/taux-progression.md` à jour dans la même PR**, ainsi que le document détaillé concerné de `apps/kpilote-api/docs/architecture/`. Sa section « Quand on modifie » liste ce qu'un tel changement touche (lectures par lot, contrats, collections, assistant, webapp, back-office, seed).
- Si le code et ce document se contredisent, signale-le au lieu de choisir en silence.

## Retours de revue

Quand un retour de revue relève un écart de convention (nommage, découpage, structure), on ne corrige pas le code tout de suite. On cherche d'abord pourquoi la règle ne l'a pas empêché : absente, floue, ou contredite par le code voisin. On corrige ou on ajoute la règle dans `.claude/rules/`, puis on corrige le code en appliquant la règle telle qu'elle vient d'être écrite. La règle part dans sa propre PR `docs(kpilote)` sur `dev`.

Pourquoi : une correction faite à la main ne vaut que pour la ligne relevée ; la même erreur revient à la PR suivante.

## Langue

Commits, PR, commentaires, messages d'erreur et textes affichés en français. Identifiants : voir `kpilote-common.md`.

## Commandes utiles

- Lint d'un projet kpilote : `pnpm -F @pilote/kpilote-api lint` (oxlint `--type-aware` + `tsc` + `prettier --check`). Même chose avec `@pilote/kpilote-webapp`, `@pilote/kpilote-admin`, `@pilote/kpilote-shared`.
- Tests : `pnpm -F @pilote/kpilote-api test` (Vitest). Lance-les toi-même avant de rendre la main.
- Prettier : uniquement sur les fichiers modifiés (`pnpm exec prettier --write <fichiers>`), jamais sur un dossier entier.

## Commits et PR

`type(scope): description en français`, scope = ticket Jira (`PIL-1793`) ou app. Le titre de PR finit par le ou les tickets entre parenthèses : `… (PIL-1994)`. Branche de base : `dev`.
