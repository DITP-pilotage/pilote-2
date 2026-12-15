# Détecter les ralentissements d'Albert, plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** mesurer Albert toutes les 30 minutes avec une sonde, prévenir l'équipe dans Tchap quand il devient lent ou tombe, et afficher un bandeau dans le chat (PIL-2122).

**Architecture :** une tâche planifiée appelle une route de PILOTE. Un cas d'usage du module `albert` interroge l'API, compare la durée à une référence, enregistre une ligne dans `llm_probes` et prévient l'équipe si l'état change. Le panel administrateur et le bandeau lisent cette table. Trois PR empilées : sonde et Tchap (tâches 1 à 6), bloc « Sonde » du panel (7 et 8), bandeau (9 et 10).

**Tech Stack :** Next.js, tRPC 11, Prisma 7 / PostgreSQL, Awilix, `ai` 7, luxon, Vitest.

**Spec :** `apps/pilote-ppg/docs/superpowers/specs/2026-12-15-albert-detection-ralentissements-design.md`

Tous les chemins partent de `apps/pilote-ppg/`. Le code de référence est `dev` à a7a5e6eb7.

## Global Constraints

- **Commits** : jamais sans l'accord explicite de Triko. Lui demander au début s'il autorise un commit local par tâche ; sinon, laisser le travail non commité. Format `type(PIL-2122): description en français`, terminé par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Ni push ni PR** sans sa demande.
- **Identifiants** : technique en anglais, métier en français. Aucune variable d'un ou deux caractères. Valeurs d'enum par `$Enums` de `@prisma/client`.
- **Tests** : `expect(result).toEqual([...])`. Pas d'autre commentaire que `// Given`, `// When`, `// Then`, sauf pour signaler une donnée propre au test. `vi.mock` ne marche pas dans les tests d'intégration serveur (`isolate: false`) : y injecter des `mock<…>()` de `vitest-mock-extended`.
- **Valeurs de la spec** : sonde toutes les 30 minutes ; délai maximal 25 secondes ; seuil 2 fois la référence ; référence sur 30 jours, 5 jours au minimum, du lundi au vendredi de 8 h à 19 h, heure de Paris ; mesure périmée après 2 heures ; bandeau relu toutes les 5 minutes.
- **Dates** : `created_at` est un `timestamp` en UTC, sans fuseau. Prisma envoie un `Date` en UTC sans fuseau : dans une requête brute, le comparer avec `${date}::timestamp`. `::timestamptz` le décalerait selon le fuseau de la session (vérifié sur la base de test).
- **Bases** : base de test avec `migrate deploy`, jamais `migrate reset`. N'écrire dans aucune autre base locale sans demander à Triko.
- **Prettier** sur les fichiers modifiés seulement ; `schema.prisma` s'édite à la main.
- **Ne pas lancer** `pnpm eval`. Demander avant de lancer l'e2e.

Commandes, depuis `apps/pilote-ppg` :

- unitaires : `pnpm vitest run --project server-unit <fichier>` (ou `--project client`) ;
- intégration : `pnpm test:server:integration <fichier>` ;
- lint : `pnpm exec dotenv run -f .env.test -- pnpm lint`.

## Précisions par rapport à la spec

- Une mesure précédente de 2 heures ou plus compte comme **absente** dans la table des états : après un arrêt de la sonde, deux mesures éloignées ne se suivent pas. L'état, lui, est conservé.
- Une erreur sans code HTTP (`UNKNOWN`) donne « Panne : erreur inconnue ».
- La phrase sur le bandeau n'entre dans les messages Tchap qu'avec la PR 3 : avant, il n'y a pas de bandeau.

## Review Focus

1. **Connexion coupée pendant la réponse** : le SDK lève alors une exception pendant la lecture du flux, au lieu d'émettre un événement d'erreur (vérifié avec `ai` 7.0.179). La mesure doit être enregistrée en échec, pas perdue dans une erreur 500. Test en tâche 4.
2. **Sonde arrêtée puis relancée** : une mesure anormale d'avant l'arrêt et une d'après ne déclenchent pas d'alerte. Test en tâche 2.
3. **Remise à zéro avec une base dont le fuseau n'est pas UTC** : la coupure tombe à la bonne heure. Test en tâche 7.
4. **Perturbation commencée la veille** : le panel affiche la date, pas seulement l'heure. Test en tâche 8.
5. **Relecture en échec dans un chat ouvert** : React Query garde la dernière valeur lue, donc `data` reste à `true`. Le bandeau doit quand même disparaître. Vérification dans le navigateur en tâche 10.

---

## PR 1 : la sonde et les messages

Branche `feat/PIL-2122-sonde-albert` depuis `origin/dev`. La spec et ce plan partent dans son premier commit.

### Task 1 : La table `llm_probes` et son dépôt

**Files :**

- Create : `src/database/prisma/migrations/20261215120000_llm_probes/migration.sql`
- Modify : `src/database/prisma/schema.prisma` (après le modèle `llm_calls`)
- Create : `src/server/albert/domain/LlmProbe.ts`, `src/server/albert/domain/LlmProbeRepository.ts`
- Create : `src/server/albert/infrastructure/PrismaLlmProbeRepository.ts`
- Test : `src/server/albert/__tests__/infrastructure/PrismaLlmProbeRepository.integration.test.ts`

**Interfaces :**

- Produces :

```ts
export const PROBE_TIMEOUT_MS = 25_000;
export type ProbeMeasure = {
  model: string;
  durationMs: number | null;
  timeToFirstOutputMs: number | null;
  outputTokens: number | null;
  failureReason: string | null;
};
export type LlmProbe = ProbeMeasure & {
  createdAt: Date;
  referenceMs: number | null;
  status: $Enums.llm_probe_status;
};
export interface LlmProbeRepository {
  save(probe: LlmProbe): Promise<void>;
  findLatest(): Promise<LlmProbe | null>;
  findLatestNormal(): Promise<LlmProbe | null>;
}
```

Pendant une perturbation, `findLatestNormal` rend la **première mesure anormale** : elle a été enregistrée à l'état `NORMAL`, juste avant le passage à `DEGRADED`. C'est l'heure de début de la perturbation.

- [ ] **Step 1 : Migration et schéma.** Enum `llm_probe_status` (`NORMAL`, `DEGRADED`). Table : `id` UUID (`gen_random_uuid()`, comme `historique_connexion`), `created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP`, `model TEXT NOT NULL`, `duration_ms`, `time_to_first_output_ms`, `output_tokens` et `reference_ms` en `INTEGER` facultatif, `failure_reason TEXT` facultatif, `status` obligatoire. Index sur `created_at`. Un commentaire SQL en tête : une ligne par mesure de la sonde, pas de purge, aucune donnée personnelle.
- [ ] **Step 2 : Générer et appliquer.** `pnpm exec dotenv run -f .env.test -- pnpm exec prisma generate`, puis la même commande avec `prisma migrate deploy`. Attendu : `20261215120000_llm_probes` appliquée.
- [ ] **Step 3 : Tests d'intégration** (échouent : le dépôt n'existe pas).
  - « rend la dernière mesure enregistrée, avec toutes ses colonnes » : enregistrer deux mesures, la plus récente en premier ; `findLatest()` → `toEqual` la plus récente, champ par champ.
  - « rend la première mesure anormale d'une perturbation » : 14 h 00 `NORMAL` 4 000 ms, 14 h 30 `NORMAL` 9 000 ms, 15 h 00 et 15 h 30 `DEGRADED` ; `findLatestNormal()` → celle de 14 h 30.
  - « ne rend rien sans mesure » : les deux méthodes → `null`.
- [ ] **Step 4 : Implémenter** `PrismaLlmProbeRepository` (constructeur `{ prisma }: { prisma: PrismaPilote }`, comme `PrismaChatConversationRepository`). Les tests passent.
- [ ] **Step 5 : Commit** `feat(PIL-2122): table des mesures de la sonde Albert`

### Task 2 : Le calcul de l'état

**Files :**

- Create : `src/server/albert/domain/probeStatus.ts`
- Test : `src/server/albert/__tests__/domain/probeStatus.unit.test.ts`

**Interfaces :**

- Consumes : `LlmProbe`, `ProbeMeasure` (tâche 1).
- Produces :

```ts
export const SLOWNESS_RATIO = 2;
export const PROBE_MAX_AGE_MS = 2 * 60 * 60 * 1000;
export const isAbnormal: (
  probe: Pick<LlmProbe, "durationMs" | "failureReason" | "referenceMs">,
) => boolean;
export const isRecent: (params: { createdAt: Date; now: Date }) => boolean;
export const nextStatus: (params: {
  previous: LlmProbe | null;
  measure: ProbeMeasure;
  referenceMs: number | null;
  now: Date;
}) => $Enums.llm_probe_status;
```

- [ ] **Step 1 : Tests unitaires** (échouent).
  - `isAbnormal` : échec sans référence → `true` ; 8 001 ms pour 4 000 → `true` ; 8 000 ms pour 4 000 → `false` ; 60 000 ms sans référence → `false`.
  - `isRecent` : 1 h 59 → `true` ; 2 h → `false`.
  - `nextStatus`, en `it.each`, référence 4 000 ms, mesure précédente 30 minutes plus tôt, « anormale » = 9 000 ms, « normale » = 4 000 ms :

| État précédent | Mesure précédente | Nouvelle mesure | Attendu    |
| -------------- | ----------------- | --------------- | ---------- |
| aucun          | absente           | anormale        | `NORMAL`   |
| `NORMAL`       | anormale          | anormale        | `DEGRADED` |
| `NORMAL`       | normale           | anormale        | `NORMAL`   |
| `NORMAL`       | anormale          | normale         | `NORMAL`   |
| `DEGRADED`     | normale           | normale         | `NORMAL`   |
| `DEGRADED`     | anormale          | normale         | `DEGRADED` |
| `DEGRADED`     | normale           | anormale        | `DEGRADED` |

- Mesure précédente vieille de 2 h : `NORMAL` + anormale puis anormale → `NORMAL` ; `DEGRADED` + normale puis normale → `DEGRADED`.

- [ ] **Step 2 : Implémenter.** La mesure précédente se juge avec sa propre `referenceMs`, pas avec la nouvelle. Les tests passent.
- [ ] **Step 3 : Commit** `feat(PIL-2122): état d'Albert d'après deux mesures de suite`

### Task 3 : La référence

**Files :**

- Create : `src/server/albert/queries/GetProbeReferenceQuery.ts`
- Create : `src/shared/albert/probeReference.ts` (les deux constantes : le panel les lit aussi, et le client ne doit pas importer Prisma)
- Test : `src/server/albert/__tests__/queries/GetProbeReferenceQuery.integration.test.ts`

**Interfaces :**

- Consumes : `SLOWNESS_RATIO` (tâche 2).
- Produces :

```ts
// src/shared/albert/probeReference.ts
export const REFERENCE_DAYS = 30;
export const MIN_REFERENCE_DAYS = 5;

// src/server/albert/queries/GetProbeReferenceQuery.ts
export type ProbeReference = {
  /** Arrondie à la milliseconde ; null sous MIN_REFERENCE_DAYS. */
  medianMs: number | null;
  days: number;
  /** Premier jour compté, AAAA-MM-JJ, heure de Paris. */
  since: string | null;
};
class GetProbeReferenceQuery {
  constructor(deps: Inject<"prisma">);
  run(params: { model: string }): Promise<ProbeReference>;
}
```

- [ ] **Step 1 : Tests d'intégration** (échouent). Dates fixes : la requête ne dépend pas de l'heure courante.
  - « donne la médiane des mesures utilisables et ignore les autres » : du lundi 30 novembre au vendredi 4 décembre 2026 à 10 h UTC, 3 900, 4 000, 4 100, 4 200 et 4 300 ms. Puis une mesure de chaque sorte à ignorer, de 100 ms sauf indication : samedi 5 décembre ; vendredi à 6 h 59 UTC (7 h 59 à Paris) ; vendredi à 18 h UTC (19 h à Paris) ; autre modèle ; état `DEGRADED` ; échec sans durée ; anormale de 9 000 ms avec une référence de 4 000. → `{ medianMs: 4100, days: 5, since: "2026-11-30" }`.
  - « n'a pas de référence sous 5 jours » : les quatre premiers jours → `{ medianMs: null, days: 4, since: "2026-11-30" }`.
  - « garde les 30 derniers jours mesurés, même après une longue interruption » : une mesure de 4 000 ms sur 31 jours ouvrés, avec un trou de 40 jours au milieu → `days: 30`, `since` = le deuxième jour.
  - « suit l'heure d'été » : lundi 6 juillet 2026 à 6 h UTC (8 h à Paris) comptée, mardi 7 à 5 h 59 UTC ignorée → `{ medianMs: null, days: 1, since: "2026-07-06" }`.
- [ ] **Step 2 : Implémenter** en `$queryRaw`, sur le modèle de `GetDailyTurnCostsQuery` : heure de Paris par `created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris'`, jours ouvrés par `isodow`, 30 derniers jours par `dense_rank() OVER (ORDER BY day DESC)`, médiane par `percentile_cont(0.5)`. Les tests passent.
- [ ] **Step 3 : Commit** `feat(PIL-2122): durée de référence de la sonde Albert`

### Task 4 : La mesure

**Files :**

- Create : `src/server/albert/infrastructure/AlbertProbe.ts`
- Modify : `src/server/albert/Albert.ts` (exporter `DEFAULT_MODEL`)
- Test : `src/server/albert/__tests__/infrastructure/AlbertProbe.unit.test.ts`

**Interfaces :**

- Consumes : `ProbeMeasure`, `PROBE_TIMEOUT_MS` (tâche 1, délai par défaut), `Albert.createProvider()`, `DEFAULT_MODEL`.
- Produces :

```ts
export const PROBE_QUESTION =
  "Écris les nombres de 1 à 300, séparés par des virgules, sans rien d'autre.";
class AlbertProbe {
  /** Ne lève jamais : tout échec est une mesure, avec sa raison. */
  measure(params?: { timeoutMs?: number }): Promise<ProbeMeasure>;
}
```

- [ ] **Step 1 : Tests unitaires** (échouent). Simuler `@/config` comme dans `Albert.unit.test.ts` et `fetch` par `vi.stubGlobal`. L'API répond en SSE, une ligne par fragment :

```ts
const fragment = (content: string, finishReason: string | null = null) =>
  `data: ${JSON.stringify({
    id: "chatcmpl-test",
    object: "chat.completion.chunk",
    created: 0,
    model: "openweight-large",
    choices: [{ index: 0, delta: { content }, finish_reason: finishReason }],
  })}\n\n`;
// Fin d'une réponse : fragment("", "stop"), puis un fragment `choices: []` avec
// usage { prompt_tokens: 30, completion_tokens: 622, total_tokens: 652 },
// puis "data: [DONE]\n\n".
```

| Réponse de l'API                                                    | `failureReason`     |
| ------------------------------------------------------------------- | ------------------- |
| 1 à 300, avec ou sans espaces après les virgules                    | `null`              |
| statut 429                                                          | `HTTP_429`          |
| fragment, puis `data: {"error":{"message":"…","code":500}}`         | `HTTP_500`          |
| fragment, puis flux coupé (`controller.error`)                      | `UNKNOWN`           |
| `fetch` rejette une `TypeError`                                     | `UNKNOWN`           |
| aucune réponse, avec `timeoutMs: 50`                                | `TIMEOUT`           |
| fragment, puis flux qui ne se ferme pas, avec `timeoutMs: 50`       | `TIMEOUT`           |
| suite arrêtée à 150 ; réponse vide ; « Je ne peux pas y répondre. » | `UNEXPECTED_OUTPUT` |

- Réussite : `toEqual({ model: "openweight-large", durationMs: expect.any(Number), timeToFirstOutputMs: expect.any(Number), outputTokens: 622, failureReason: null })`.
- Échec : `durationMs` vaut `null`, et `fetch` n'est appelé qu'une fois.
- Corps envoyé : un seul message, `user`, avec `PROBE_QUESTION` ; `temperature: 0`, `reasoning_effort: "low"`, `stream: true`.

- [ ] **Step 2 : Implémenter** avec `streamText` sur `Albert.createProvider().chat(DEFAULT_MODEL)`, sans passer par les méthodes d'`Albert` (elles écrivent dans `llm_calls`). `maxRetries: 0`, `abortSignal: AbortSignal.timeout(timeoutMs)`, lecture de `fullStream` dans un `try`. Ordre de jugement :
  1. signal interrompu → `TIMEOUT` ;
  2. erreur émise ou levée → `HTTP_<statusCode>` si `statusCode` est un nombre, sinon `UNKNOWN` (ne pas tester `APICallError.isInstance` : l'erreur reçue dans le flux n'en est pas une) ;
  3. texte différent de la suite, espaces retirés → `UNEXPECTED_OUTPUT`.

  La première sortie est le premier `reasoning-delta` ou `text-delta`. Fournir un `onError` vide, sinon le SDK écrit l'erreur dans la console. Les tests passent.

- [ ] **Step 3 : Commit** `feat(PIL-2122): sonde de l'API Albert`

### Task 5 : Les messages à l'équipe

**Files :**

- Create : `src/shared/albert/probeTime.ts`, `src/server/albert/domain/statusChangeMessage.ts`
- Test : `src/server/albert/__tests__/domain/statusChangeMessage.unit.test.ts`

**Interfaces :**

- Consumes : `LlmProbe`, `PROBE_TIMEOUT_MS`, `formatSeconds({ ms })` de `@/components/PagePanelAdministrateur/Albert/turnCostFormat`.
- Produces : `formatProbeTime({ date }: { date: Date }): string` (« 14 h 00 », heure de Paris) ; `statusChangeMessage({ probe, startedAt }: { probe: LlmProbe; startedAt: Date }): string`.

- [ ] **Step 1 : Tests unitaires** (échouent). Les phrases sont séparées par une ligne vide (`"\n\n"`) : Tchap reçoit du Markdown, qui colle deux lignes simples. `startedAt` = 13 h UTC (14 h à Paris).

| Mesure                                   | Message attendu                                                                                                                               |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `DEGRADED`, 11 200 ms, référence 4 200   | `⚠️ Albert est perturbé depuis 14 h 00` / `Lenteur : 11,2 s en réponse à la sonde, contre 4,2 s d'habitude (× 2,7)`                           |
| `DEGRADED`, `TIMEOUT`                    | … / `Panne : aucune réponse en 25 secondes`                                                                                                   |
| `DEGRADED`, `HTTP_429`                   | … / `Panne : erreur 429 de l'API`                                                                                                             |
| `DEGRADED`, `UNEXPECTED_OUTPUT`          | … / `Panne : réponse inattendue`                                                                                                              |
| `DEGRADED`, `UNKNOWN`                    | … / `Panne : erreur inconnue`                                                                                                                 |
| `NORMAL` à 15 h 30 UTC, référence 4 200  | `✅ Albert est revenu à la normale à 16 h 30` / `Perturbation de 2 h 30.`                                                                     |
| `NORMAL` à 15 h 30 UTC, référence `null` | `✅ Albert n'est plus signalé comme perturbé depuis 16 h 30` / `Référence en construction : seules les pannes sont détectées pour l'instant.` |

- [ ] **Step 2 : Implémenter.** Les tests passent.
- [ ] **Step 3 : Commit** `feat(PIL-2122): messages de début et de fin de perturbation`

### Task 6 : Le cas d'usage, Tchap et la tâche planifiée

**Files :**

- Create : `src/server/albert/domain/TeamNotifier.ts`, `src/server/albert/infrastructure/TchapTeamNotifier.ts`
- Create : `src/server/albert/usecases/RunLlmProbeUseCase.ts`
- Create : `src/pages/api/admin/cron/sonde-albert.ts`
- Modify : `src/server/albert/module.ts`, `src/config.ts` (bloc `tchap`), `.env.example`, `cron.json`
- Test : `src/server/albert/__tests__/usecases/RunLlmProbeUseCase.integration.test.ts`, `src/server/albert/__tests__/infrastructure/TchapTeamNotifier.unit.test.ts`

**Interfaces :**

- Consumes : tout ce que produisent les tâches 1 à 5.
- Produces : `TeamNotifier { notify(params: { message: string }): void }` ; `RunLlmProbeUseCase.execute(params?: { now?: Date }): Promise<LlmProbe>` ; dans le conteneur `albert` : `albertProbe`, `llmProbeRepository`, `getProbeReferenceQuery`, `teamNotifier`, `runLlmProbeUseCase`.

- [ ] **Step 1 : Tests d'intégration du cas d'usage** (échouent). Vrais dépôt et requête ; `AlbertProbe` et `TeamNotifier` simulés. Point de départ : 4 000 ms par jour du 30 novembre au 4 décembre 2026, à 10 h UTC.
  - « prévient une fois au début et une fois à la fin » : le lundi 14 décembre, de 13 h à 15 h 30 UTC toutes les 30 minutes, 4 100, 9 000, 9 500, 9 000, 4 000 et 4 100 ms. États rendus : `NORMAL`, `NORMAL`, `DEGRADED`, `DEGRADED`, `DEGRADED`, `NORMAL`. Appels à `notify`, exactement deux : « ⚠️ Albert est perturbé depuis 14 h 30 » avec « 9,5 s … contre 4,0 s d'habitude (× 2,4) », puis « ✅ Albert est revenu à la normale à 16 h 30 » avec « Perturbation de 2 h 00. ». La table contient ces six mesures, à la bonne date.
  - « détecte encore une lenteur après plus de 30 jours, et une rechute juste après » : ajouter une ligne `DEGRADED` de 9 000 ms par jour du 7 décembre 2026 au 20 janvier 2027. Le 21 janvier, toutes les 30 minutes : 9 000 → `DEGRADED` avec `referenceMs: 4000` ; 4 000 → `DEGRADED` ; 4 000 → `NORMAL` ; 9 000 → `NORMAL` ; 9 000 → `DEGRADED`.
  - « sans référence, détecte une panne mais pas une lenteur » : table vide, deux fois 60 000 ms → `NORMAL`, `NORMAL` ; puis deux fois `TIMEOUT` → `NORMAL`, `DEGRADED`.
- [ ] **Step 2 : Test unitaire de `TchapTeamNotifier`** (échoue), avec `vi.mock` de `@/config` et de `@/server/utils/notification-tchap` : `scalingoEnvironment` à `PROD` → `envoieMessageTchap` appelé avec le message, l'URL, `tchap.roomIdAlbert` et le jeton ; à `PREPROD` → jamais appelé.
- [ ] **Step 3 : Implémenter le cas d'usage et le notifieur.** Ajouter d'abord `roomIdAlbert` (`TCHAP_ROOM_ID_ALBERT`, défaut `""`) au bloc `tchap` de `config.ts`, et `TCHAP_ROOM_ID_ALBERT=TBD` à `.env.example`. `createdAt` = `now`, l'heure du début de la mesure. Enregistrer **avant** de prévenir. Ne prévenir que si l'état change par rapport à la dernière mesure (sans mesure : `NORMAL`). Début de la perturbation : `findLatestNormal()`, lu avant l'enregistrement. `envoieMessageTchap` journalise déjà ses propres erreurs. Déclarer les cinq entrées dans `module.ts`. Les tests passent.
- [ ] **Step 4 : Route et tâche planifiée.**
  - Route `POST` sous `onlyCron`, calquée sur `purge-conversations-albert.ts`, source `cron/sonde-albert`. Elle répond 200 avec `{ status, durationMs, failureReason }`, même si la mesure est un échec ; 500 si le cas d'usage lève.
  - Dans `cron.json` : `*/30 * * * * curl -X POST -H \"Authorization: Bearer $CRON_AUTH_SECRET\" \"$APP_URL/api/admin/cron/sonde-albert\"`.
- [ ] **Step 5 : Essai réel.** Demander à Triko quelle base locale utiliser (la route écrit une ligne), lancer l'application (`preview_start` « pilote-ppg ») et appeler la route deux fois avec le secret local, sans l'afficher. Attendu : 200, `failureReason: null`, une durée de l'ordre de 4 à 5 s. Sans secret : 401.
- [ ] **Step 6 : Fin de la PR 1.** Lint et tests du dossier `src/server/albert` verts. Commit `feat(PIL-2122): sonde planifiée et alertes Tchap`.

---

## PR 2 : le bloc « Sonde » du panel administrateur

Branche `feat/PIL-2122-panel-sonde-albert` depuis la branche de la PR 1.

### Task 7 : Remise à zéro et lecture de l'état

**Files :**

- Modify : `src/server/gestion-contenu/domain/VariableContenuDisponible.ts`, `src/server/gestion-contenu/module.ts`
- Modify : `src/server/albert/queries/GetProbeReferenceQuery.ts`, `src/server/albert/module.ts`, `src/server/albert/infrastructure/trpc/albert.ts`
- Create : `src/server/albert/usecases/ResetProbeReferenceUseCase.ts`, `src/server/albert/queries/GetProbeStatusQuery.ts`
- Test : `GetProbeReferenceQuery.integration.test.ts` (compléter), `src/server/albert/__tests__/queries/GetProbeStatusQuery.integration.test.ts`, `src/server/albert/__tests__/infrastructure/trpc/albertProbe.integration.test.ts`

**Interfaces :**

- Consumes : `LlmProbeRepository`, `GetProbeReferenceQuery.run`, `ProbeReference`, `DEFAULT_MODEL`.
- Produces :
  - clé `NEXT_BD_ALBERT_PROBE_REFERENCE_START: string` (date ISO) dans `VARIABLE_CONTENU_DISPONIBLE`, exclue de `FeatureFlipKey` comme les trois `NEXT_BD_FF_BANDEAU_…` ;
  - `gestionContenuRepository` exporté par le module `gestionContenu`, et ce module importé par `albert` (modèle : `albert-access/module.ts`) ;
  - `ResetProbeReferenceUseCase.execute(params?: { now?: Date }): Promise<void>` ;
  - `GetProbeReferenceQuery` reçoit aussi `gestionContenuRepository` ; la signature de `run` ne change pas ;
  - `GetProbeStatusQuery.run(): Promise<ProbeStatus>`, et les procédures tRPC `albert.probe.status` et `albert.probe.resetReference`.

```ts
export type ProbeStatus = {
  status: $Enums.llm_probe_status;
  degradedSince: Date | null;
  latest: Pick<LlmProbe, "createdAt" | "durationMs" | "failureReason"> | null;
  reference: ProbeReference;
};
```

- [ ] **Step 1 : Tests d'intégration** (échouent).
  - Référence, « ne compte que les mesures postérieures à la remise à zéro » : cinq jours à 4 000 ms du 30 novembre au 4 décembre 2026, à 10 h UTC, puis 6 000 ms du 7 au 11 décembre. Après `execute({ now: 2026-12-07T09:00Z })` → `{ medianMs: 6000, days: 5, since: "2026-12-07" }`.
  - Référence, « coupe à la bonne heure quel que soit le fuseau de la session » : mêmes données et même remise à zéro, plus une mesure de 100 ms le 7 décembre à 8 h UTC. Juste avant l'appel, `SET LOCAL TIME ZONE 'America/New_York'` dans la transaction → même résultat.
  - Cas d'usage de la tâche 6, « une remise à zéro pendant une lenteur ramène à la normale en deux mesures » : état `DEGRADED` à 9 000 ms, remise à zéro, puis deux mesures de 9 000 ms → `DEGRADED`, `NORMAL`, avec un message « ✅ Albert n'est plus signalé comme perturbé ».
  - État, « pendant une perturbation » : les quatre mesures du test de `findLatestNormal` → `status: DEGRADED`, `degradedSince` à 14 h 30, `latest` de 15 h 30.
  - État, « sans mesure » → `{ status: NORMAL, degradedSince: null, latest: null, reference: { medianMs: null, days: 0, since: null } }`.
  - Accès, par `albertRouter.createCaller({ session })` : avec un profil autre que `DITP_ADMIN`, `probe.status()` et `probe.resetReference()` rejettent « Accès réservé aux administrateurs », et rien n'est écrit dans `gestion_contenu` ; avec `DITP_ADMIN`, `resetReference` écrit la date.
- [ ] **Step 2 : Implémenter.** Comparer avec `created_at >= ${resetAt}::timestamp` (voir Global Constraints). Garde d'accès identique à celle de `dailyCosts`. Les tests passent, ceux des tâches 3 et 6 aussi.
- [ ] **Step 3 : Commit** `feat(PIL-2122): remise à zéro de la référence de la sonde`

### Task 8 : Le bloc « Sonde »

**Files :**

- Modify : `src/shared/albert/probeTime.ts`, `src/client/components/PagePanelAdministrateur/Albert/AlbertTurnCosts.tsx`
- Create, dans `src/client/components/PagePanelAdministrateur/Albert/` : `probeStatusText.ts`, `AlbertProbeStatus.tsx`, `ModaleNouvelleReference.tsx`
- Test : `src/client/components/PagePanelAdministrateur/Albert/probeStatusText.unit.test.ts`

**Interfaces :**

- Consumes : `ProbeStatus` (en `import type`), `MIN_REFERENCE_DAYS` de `@/shared/albert/probeReference`, `api.albert.probe`, `formatSeconds`.
- Produces : `formatProbeMoment({ date, now }): string` (« à 14 h 30 » le jour même à Paris, sinon « le 14 décembre à 14 h 30 ») ; `probeStatusText({ probeStatus, now }: { probeStatus: ProbeStatus; now: Date }): { state: string; reference: string }`.

- [ ] **Step 1 : Tests unitaires** (échouent), `now` = 15 décembre 2026, 16 h à Paris.

| Cas                                         | Texte attendu                                                                                      |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| normal, 4 100 ms à 14 h 30                  | `État : normal. Dernière mesure à 14 h 30 : 4,1 s.`                                                |
| perturbé depuis 14 h 00, 9 500 ms à 15 h 30 | `État : perturbé depuis 14 h 00. Dernière mesure à 15 h 30 : 9,5 s.`                               |
| perturbé depuis la veille à 14 h 00         | `État : perturbé depuis le 14 décembre à 14 h 00. …`                                               |
| dernière mesure en échec                    | `… Dernière mesure à 14 h 30 : échec.`                                                             |
| sonde arrêtée depuis la veille              | `… Dernière mesure le 14 décembre à 14 h 30 : 4,1 s.`                                              |
| aucune mesure                               | `Aucune mesure pour l'instant.`                                                                    |
| référence 4 200 ms, 22 jours, depuis le 4/1 | `Référence : 4,2 s, médiane de 22 jours de mesures depuis le 4 janvier.`                           |
| 3 jours mesurés                             | `Référence en construction : 3 jours de mesures sur 5. Les lenteurs ne sont pas encore détectées.` |
| 1 jour mesuré                               | `Référence en construction : 1 jour de mesures sur 5. Les lenteurs ne sont pas encore détectées.`  |

- [ ] **Step 2 : Implémenter** les deux fonctions ; les tests passent.
- [ ] **Step 3 : Le bloc et sa confirmation.** `AlbertProbeStatus` en premier dans `AlbertTurnCosts` : titre « Sonde », les deux phrases, puis un `Button` secondaire « Repartir d'une nouvelle référence ». `ModaleNouvelleReference` sur le modèle de `Formations/ModaleSuppressionPeriode.tsx` (toast, double clic ignoré, bouton jamais désactivé) : titre « Repartir d'une nouvelle référence », boutons « Annuler » et « Repartir de zéro », texte exact : « Les mesures déjà prises ne compteront plus. Pendant au moins 5 jours ouvrés, seules les pannes seront détectées. Si Albert est signalé comme perturbé à cause d'une lenteur, le bandeau disparaîtra dans l'heure. » Au succès : invalider `albert.probe.status` et afficher « Nouvelle référence en construction. »
- [ ] **Step 4 : Vérifier dans le navigateur**, sur la base locale choisie par Triko : onglet « Performances », sans mesure puis avec ; remise à zéro annulée, puis confirmée ; aucune erreur en console. Capture pour la PR.
- [ ] **Step 5 : Fin de la PR 2.** Lint et tests verts. Commit `feat(PIL-2122): état de la sonde Albert dans le panel administrateur`.

---

## PR 3 : le bandeau et son interrupteur

Branche `feat/PIL-2122-bandeau-albert-perturbe` depuis la branche de la PR 2.

### Task 9 : L'interrupteur et la lecture du bandeau

**Files :**

- Modify : `src/config.ts` (bloc `featureFlip`), `src/server/gestion-contenu/domain/VariableContenuDisponible.ts`, `.env.e2e`
- Create : `src/server/albert/queries/IsAlbertDisruptedQuery.ts`
- Modify : `src/server/albert/module.ts`, `src/server/albert/infrastructure/trpc/albert.ts`, `src/server/albert/domain/statusChangeMessage.ts`, `src/server/albert/usecases/RunLlmProbeUseCase.ts`
- Test : `src/server/albert/__tests__/queries/IsAlbertDisruptedQuery.integration.test.ts`, et les tests des tâches 5, 6 et 7

**Interfaces :**

- Consumes : `LlmProbeRepository.findLatest`, `isRecent`, `recupererToutesLesVariablesContenuUseCase` (déjà exporté par `gestionContenu`, tient compte du panel administrateur).
- Produces : flag `NEXT_PUBLIC_FF_BANDEAU_ALBERT_PERTURBE`, clé de config `bandeauAlbertPerturbe`, libellé « Bandeau Albert perturbé », défaut `false` ; `IsAlbertDisruptedQuery.run(params?: { now?: Date }): Promise<boolean>` ; procédure `albert.isDisrupted`, protégée par `assertAlbertAccess` ; `statusChangeMessage({ probe, startedAt, bannerEnabled })`.

- [ ] **Step 1 : Tests de la lecture** (échouent), cas d'usage des variables simulé : flag allumé et `DEGRADED` il y a 30 minutes → `true` ; flag éteint → `false` ; `NORMAL` → `false` ; `DEGRADED` il y a 2 h → `false` ; aucune mesure → `false`.
- [ ] **Step 2 : Tests des messages** (échouent).
  - Début : troisième phrase « Le bandeau est affiché aux utilisateurs. » si allumé, « Le bandeau est désactivé. » sinon.
  - Fin avec référence : la deuxième phrase devient « Perturbation de 2 h 30. Le bandeau est retiré. » ou « Perturbation de 2 h 30. Le bandeau est désactivé. »
  - Fin sans référence : inchangée.
- [ ] **Step 3 : Implémenter**, et ajouter `NEXT_PUBLIC_FF_BANDEAU_ALBERT_PERTURBE=false` à `.env.e2e`. `.env.example` renvoie à `config.ts` pour les flags : rien à y ajouter. Les tests passent.
- [ ] **Step 4 : Commit** `feat(PIL-2122): interrupteur et lecture du bandeau Albert`

### Task 10 : Le bandeau dans le chat

**Files :**

- Create : `src/client/components/_commons/ChatUI/BandeauAlbertPerturbe.tsx`
- Modify : `src/client/components/_commons/ChatUI/AlbertContenu.tsx` (entre `AlbertEnTete` et `BandeauChangementContexte`)

**Interfaces :**

- Consumes : `api.albert.isDisrupted`.
- Produces : `BandeauAlbertPerturbe = () => JSX.Element | null`.

- [ ] **Step 1 : Le composant.** `useQuery(undefined, { refetchInterval: 5 * 60 * 1000 })`. Affiché seulement si `isSuccess && data` : après une relecture en échec, `data` garde l'ancienne valeur. Même gabarit que `BandeauChangementContexte` (`text-xs`, bordure basse, `role="status"`), couleurs `bg-dsfr-warning-950 text-dsfr-warning-425`, `WarningIcon`, sans bouton de fermeture. Texte exact : « Albert est perturbé en ce moment. Les réponses peuvent être lentes ou échouer. » Pas de test automatique : aucun composant du dépôt n'est testé avec un appel tRPC simulé, la règle est testée côté serveur (tâche 9).
- [ ] **Step 2 : Vérifier dans le navigateur**, sur la base locale choisie par Triko, avec deux lignes `DEGRADED` récentes et l'intervalle réduit à 5 s le temps de l'essai :
  - flag éteint → pas de bandeau ; allumé depuis le panel → bandeau dans la fenêtre, le panneau latéral et le plein écran, et à 375 px de large ;
  - chat ouvert, ajouter une ligne `NORMAL` → le bandeau disparaît sans rechargement ;
  - bandeau affiché, faire échouer la lecture (arrêter le serveur) → il disparaît une fois les nouvelles tentatives épuisées ;
  - la saisie et l'envoi fonctionnent avec le bandeau.

  Remettre l'intervalle à 5 minutes et retirer les lignes ajoutées. Captures pour la PR.

- [ ] **Step 3 : Fin de la PR 3.** Lint et tests verts. Proposer l'e2e à Triko. Commit `feat(PIL-2122): bandeau quand Albert est perturbé`.

---

## Après les trois PR

À la demande de Triko : pousser les branches, ouvrir les PR (titres terminés par `(PIL-2122)`, la première sur `dev`, chacune des deux autres sur la précédente) et créer la pile GitHub.

Avant la mise en production, reprendre la liste « À vérifier » de la spec : septième tâche Scalingo, compte Tchap dans le salon, clé Albert des evals, équipe Metabase, libellé du bandeau par Johan. Renseigner `TCHAP_ROOM_ID_ALBERT` en production.
