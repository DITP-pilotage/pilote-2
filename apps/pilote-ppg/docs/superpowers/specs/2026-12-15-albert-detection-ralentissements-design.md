# Détecter les ralentissements d'Albert et prévenir l'équipe et les utilisateurs

Date : 2026-12-15 · Ticket : PIL-2122 · Base : `dev` · Trois PR empilées · Statut : validé

Dans ce document, **(Triko)** marque une décision prise en discussion. Le reste est proposé et se corrige à la relecture.

## Intention

Quand Albert ralentit ou ne répond plus, l'utilisateur le voit au lieu de subir, et l'équipe est prévenue sans avoir à surveiller. Les deux s'arrêtent d'eux-mêmes au retour à la normale.

## Constat

- Les tickets liés comptent 343 échanges du 2 octobre au 27 novembre, soit 8 à 9 par jour ouvré et moins d'un par demi-heure. La base d'origine n'est pas précisée, le volume de production reste à confirmer.
- La durée d'un échange dépend de la question : 5,6 s en médiane en octobre, 44 à 54 s pour un encart de synthèse. Une moyenne sur une demi-heure mesure surtout ce qui a été demandé.
- Un échange abandonné ou en erreur n'est pas enregistré dans `llm_calls` (`onFinish` n'est pas appelé, vérifié avec `ai` 7.0.179). Une panne complète ne laisse aucune trace.
- Avec une moyenne glissante de 30 jours et un seuil à +25 %, un ralentissement durable comme celui du 5 novembre (de 6 à 22 ms par token) cesserait d'être détecté au bout de trois semaines environ : il entrerait dans sa propre référence.
- D'après PIL-2055, l'API écrit plus vite le soir qu'en journée.

## Objectifs, non-objectifs, anti-objectifs

- Objectif : un ralentissement ou une panne d'Albert est détecté en une heure environ, même sans utilisateur connecté.
- Objectif : l'équipe reçoit un message au début et à la fin de chaque perturbation, et seulement là.
- Objectif : chaque mesure est conservée en base, dans une table que l'équipe qui gère Metabase peut lire telle quelle.
- Non-objectif : détecter un ralentissement causé par notre code (prompt plus long, étapes en plus). La sonde ne mesure que le service. Le tableau de l'onglet « Performances » du panel administrateur et son seuil de 12 ms par token restent inchangés et couvrent ce cas.
- Non-objectif : enregistrer les échanges abandonnés ou en erreur dans `llm_calls`.
- Non-objectif : les vues Metabase demandées par le ticket. **Une autre équipe s'en charge (Triko)** ; ici, il faut seulement que les données lui soient accessibles.
- Non-objectif : l'assistant de kpilote.
- Anti-objectif : gêner ou bloquer la saisie pendant une perturbation.
- Anti-objectif : des alertes si fréquentes que l'équipe cesse de les lire.

## Approches

- **A. Dans PILOTE, une seule table (retenue, Triko).** Une tâche planifiée appelle une route de PILOTE. Chaque mesure est une ligne qui porte aussi l'état qui en résulte. Le bandeau, les messages et Metabase lisent cette table.
- **B. Dans PILOTE, avec une table d'incidents en plus.** Lister les incidents est immédiat, mais deux tables sont à garder cohérentes pour une information que la première contient déjà.
- **C. Dans l'application des datajobs (Python).** Évite la limite de tâches de Scalingo, mais la sonde vivrait loin du code du chat et pourrait mesurer un autre modèle que le sien.

Écartée d'emblée : `application_log`, purgée après 14 jours alors que la référence en demande au moins 30.

## Comportement

### La sonde (Triko : une sonde plutôt que les vrais échanges)

- Toutes les 30 minutes, jour et nuit, PILOTE envoie à Albert une question fixe, sur le modèle par défaut du chat (`openweight-large`), sans outil ni donnée de PILOTE : « Écris les nombres de 1 à 300, séparés par des virgules, sans rien d'autre. » La réponse a toujours la même longueur, donc les durées se comparent.
- **La question est posée au modèle directement, sans le prompt système du chat.** C'est ce prompt (`systemPrompt.ts`) qui demande de refuser les questions sans rapport avec PILOTE ; posée dans le chat, celle-ci le serait sans doute.
- Essai du 15 décembre, vers 12 h, sur la vraie API : 8 réponses exactes sur 8, 622 tokens à chaque fois, entre 3,7 et 4,9 s. La même question de 1 à 60 ne dure qu'une seconde : une seconde d'attente sur le réseau suffirait à doubler la mesure.
- L'appel est fait en flux, sans nouvel essai automatique, à température 0, avec un raisonnement « low ».
- **La valeur comparée est la durée totale de la réponse.** Le délai avant la première sortie et le nombre de tokens écrits sont enregistrés pour l'analyse.
- Sans réponse complète au bout de 25 secondes, ou en cas d'erreur de l'API (429 compris : les utilisateurs la subissent aussi), la mesure est un **échec**.
- Une réponse qui n'est pas la suite attendue, espaces mis à part (vide, coupée, refus), est aussi un **échec** : plus courte, elle passerait sinon pour une réponse rapide.
- La sonde n'écrit pas dans `llm_calls` : elle fausserait le suivi des conversations.

### La référence

Une mesure est **utilisable** si elle est :

- prise du lundi au vendredi, entre 8 h et 19 h, heure de Paris (jours fériés non exclus) ;
- prise sur le même modèle ;
- ni en échec, ni anormale, ni prise pendant une perturbation ;
- postérieure à la dernière remise à zéro de la référence, s'il y en a eu une.

La référence est la **médiane** des durées des mesures utilisables des **30 derniers jours qui en comptent au moins une**, comme le demande le ticket (« les 30 derniers jours pour lesquels de la donnée est présente »). Ce ne sont pas 30 jours calendaires : une perturbation, même très longue, n'entre pas dans la référence et ne la fait pas disparaître non plus. Le bandeau reste donc affiché tant qu'elle dure, et une rechute est jugée aussitôt.

Il faut au moins **5 jours** avec des mesures utilisables. En dessous, il n'y a pas de référence : une lenteur ne peut pas être jugée, un échec si.

### La remise à zéro de la référence (Triko : dans le panel administrateur, pas par variable d'environnement)

Si Albert devient pour de bon plus de deux fois plus lent, la référence ne s'y adapte pas, et le bandeau reste affiché : c'est voulu. Un administrateur décide alors que cette vitesse est la nouvelle normale, sans accès à Scalingo ni redémarrage de l'application. La remise à zéro sert aussi quand la question de la sonde change.

Un bloc en haut de l'onglet « Performances » d'Albert, réservé aux administrateurs DITP comme le reste de l'onglet :

```
Sonde
État : normal. Dernière mesure à 14 h 30 : 4,1 s.
Référence : 4,2 s, médiane de 22 jours de mesures depuis le 4 janvier.
[ Repartir d'une nouvelle référence ]
```

- Sans référence : « Référence en construction : 3 jours de mesures sur 5. Les lenteurs ne sont pas encore détectées. »
- Pendant une perturbation, un bandeau d'avertissement remplace la ligne d'état : « Albert est perturbé depuis 14 h 00. Dernière mesure à 14 h 30 : 11,2 s. »
- Le bouton ouvre une confirmation : « Les mesures déjà prises ne compteront plus. Pendant au moins 5 jours ouvrés, seules les pannes seront détectées. Si Albert est signalé comme perturbé à cause d'une lenteur, le bandeau disparaîtra dans l'heure. »
- La date du clic est enregistrée dans `gestion_contenu`, comme le texte du bandeau d'indisponibilité. Les mesures antérieures restent en base.
- L'état n'est pas forcé : sans référence, une lenteur ne compte plus comme anormale, donc deux mesures réussies ramènent à l'état normal.

### L'état

Une mesure est **anormale** si elle est en échec, ou si sa durée dépasse **deux fois la référence (Triko)**.

| État précédent | Mesure précédente  | Nouvelle mesure | Nouvel état  |
| -------------- | ------------------ | --------------- | ------------ |
| Normal         | anormale           | anormale        | **Perturbé** |
| Normal         | normale ou absente | anormale        | Normal       |
| Normal         | indifférente       | normale         | Normal       |
| Perturbé       | normale            | normale         | **Normal**   |
| Perturbé       | anormale           | normale         | Perturbé     |
| Perturbé       | indifférente       | anormale        | Perturbé     |

Lenteur et panne donnent le même état **(Triko : un seul message)**.

### Les messages à l'équipe

Un message Tchap part à chaque changement d'état, et seulement là, dans le salon `log.datajob.prod` (choix du ticket). Comme pour les autres rapports, rien n'est envoyé hors production, sauf si la route est appelée avec `?force=true`, pour les essais.

```
⚠️ Albert est perturbé depuis 14 h 00
Lenteur : 11,2 s en réponse à la sonde, contre 4,2 s d'habitude (× 2,7)

✅ Albert est revenu à la normale à 16 h 30
Perturbation de 2 h 30.
```

- « depuis » est l'heure de la première des deux mesures anormales ; l'heure de retour est celle de la mesure qui confirme. Heures de Paris.
- La cause est celle de la dernière mesure. Pour un échec : « Panne : aucune réponse en 25 secondes », « Panne : erreur 429 de l'API » ou « Panne : réponse inattendue ».
- Les messages ne disent rien du bandeau : l'interrupteur n'est lu que côté front.
- Sans référence, on ne sait pas si Albert a retrouvé sa vitesse. Le second message devient « Albert n'est plus signalé comme perturbé depuis 16 h 30 », suivi de « Référence en construction : seules les pannes sont détectées pour l'instant. »

### Le bandeau

```
┌──────────────────────────────────────────────┐
│ Albert                              – ⤢ ✕    │
├──────────────────────────────────────────────┤
│ ⚠ Albert est perturbé en ce moment. Les      │
│   réponses peuvent être lentes ou échouer.   │
├──────────────────────────────────────────────┤
│  (conversation, utilisable normalement)      │
└──────────────────────────────────────────────┘
```

- Juste sous l'en-tête, dans `AlbertContenu` : il couvre la fenêtre, le panneau latéral et le plein écran. Pas dans le chat du panel administrateur.
- Couleurs d'avertissement du DSFR, taille de texte des autres bandeaux du chat, `role="status"`. Pas de bouton de fermeture.
- Affiché si l'interrupteur est allumé, si la dernière mesure est à l'état perturbé **et** si elle a moins de 2 heures. Au-delà, la sonde ne tourne plus et on ne sait rien.
- L'état est relu toutes les 5 minutes tant que le chat est ouvert. Si cette lecture échoue, pas de bandeau.
- Libellé provisoire, à valider par Johan.

### L'interrupteur (Triko : bandeau éteint au départ)

`NEXT_PUBLIC_FF_BANDEAU_ALBERT_PERTURBE`, « Bandeau Albert perturbé », à `false` par défaut, dans la liste des feature flips du panel administrateur. Il ne commande que le bandeau : la sonde et les messages Tchap fonctionnent dès la mise en production. Il est lu côté front seulement, avec `useEnv` **(Triko)** ; éteint, le chat n'interroge pas l'état d'Albert.

À savoir pour l'allumer : une référence construite pendant les congés de fin d'année risque d'être trop basse, si l'API est moins chargée. Attendre quelques semaines de mesures normales en janvier, ou repartir d'une nouvelle référence à la rentrée. Le bloc « Sonde » montre quand elle est prête.

## Ce qui change

### PR 1 : la sonde et les messages

1. Migration et `schema.prisma` : table `mesure_sonde_albert`.

   | Colonne                   | Type                      | Rôle                                                                               |
   | ------------------------- | ------------------------- | ---------------------------------------------------------------------------------- |
   | `id`                      | uuid                      |                                                                                    |
   | `created_at`              | timestamp, UTC            | date de la mesure, index                                                           |
   | `model`                   | texte                     | modèle interrogé                                                                   |
   | `duration_ms`             | entier, vide si échec     | valeur comparée                                                                    |
   | `time_to_first_output_ms` | entier, facultatif        | analyse                                                                            |
   | `output_tokens`           | entier, facultatif        | vérifie que la longueur est stable                                                 |
   | `failure_reason`          | texte, facultatif         | vide = réussite ; sinon `TIMEOUT`, `HTTP_<code>`, `UNEXPECTED_OUTPUT` ou `UNKNOWN` |
   | `reference_ms`            | entier, facultatif        | référence du moment, vide si elle n'existe pas encore                              |
   | `status`                  | enum `NORMAL`, `PERTURBE` | état qui résulte de la mesure                                                      |

   Pas de purge : 48 lignes par jour, aucune donnée personnelle.

2. Le calcul de l'état est une fonction pure, sans base ni appel réseau.
3. Un cas d'usage du module `albert` mesure, calcule, enregistre, puis prévient en cas de changement d'état. Un message qui ne part pas est journalisé et n'annule pas la mesure.
4. Route `POST /api/admin/cron/sonde-albert`, protégée par `onlyCron`, et une ligne dans `cron.json` (`*/30 * * * *`). Une mesure en échec est un résultat normal : la route répond 200.
5. Configuration : `TCHAP_ROOM_ID_ALBERT` et sa ligne dans `.env.example`.

### PR 2 : le bloc « Sonde » et la remise à zéro

1. La date de remise à zéro dans `gestion_contenu`, lue par le calcul de la référence.
2. Une lecture et une mutation tRPC du routeur `albert`, réservées à `DITP_ADMIN` comme `dailyCosts`.
3. Le bloc et sa confirmation dans l'onglet « Performances ».

Elle passe avant le bandeau : on voit ainsi si la référence est prête avant de l'allumer, et on peut l'éteindre s'il reste bloqué.

### PR 3 : le bandeau et son interrupteur

1. Le feature flip, ajouté comme les autres (`config.ts`, `VariableContenuDisponible.ts`, `.env.example`, `.env.e2e`).
2. Une lecture tRPC du routeur `albert`, ouverte aux utilisateurs qui ont accès à l'assistant, qui dit si Albert est perturbé. L'état et l'âge de la mesure sont jugés côté serveur, l'interrupteur côté front.
3. Le composant du bandeau dans `AlbertContenu`.

### Les données pour Metabase

Rien à construire au-delà de la table `mesure_sonde_albert` : une ligne par mesure, datée, avec la durée, l'échec éventuel et l'état. Les pics d'activité se lisent déjà dans `llm_calls.created_at`. Le tableau des colonnes ci-dessus suffit à la décrire à l'autre équipe.

## Critères d'acceptation

- [ ] Deux mesures anormales de suite déclenchent un seul message à l'équipe ; les suivantes n'en déclenchent pas d'autre.
- [ ] Deux mesures normales de suite déclenchent le message de retour à la normale.
- [ ] Une mesure anormale isolée ne change rien.
- [ ] Une lenteur qui dure plus de 30 jours reste détectée, et une rechute juste après son retour à la normale l'est aussi.
- [ ] Sans référence, une panne est détectée et une lenteur ne l'est pas.
- [ ] Une réponse refusée, vide ou coupée compte comme un échec.
- [ ] Après une remise à zéro pendant une lenteur, l'état redevient normal en deux mesures, et la nouvelle référence n'utilise aucune mesure antérieure.
- [ ] Un utilisateur qui n'est pas administrateur DITP ne peut ni lire le bloc « Sonde » ni remettre la référence à zéro.
- [ ] Interrupteur allumé, le bandeau apparaît et disparaît dans un chat déjà ouvert, sans rechargement ; interrupteur éteint, il n'apparaît jamais.
- [ ] Si la dernière mesure a plus de 2 heures, le bandeau n'apparaît pas.
- [ ] La saisie et l'envoi fonctionnent pendant une perturbation.
- [ ] Chaque mesure, réussie ou en échec, est une ligne de `mesure_sonde_albert`.

## À vérifier avant la mise en production

- **Scalingo :** sa documentation annonce 5 tâches planifiées au plus par application, sauf demande au support. `cron.json` en compte déjà 6, il y a donc sans doute une dérogation ; vérifier qu'une septième passe. Sinon, l'application des datajobs appelle la route toutes les 30 minutes.
- **Tchap :** le compte qui envoie les messages de PILOTE doit être membre du salon `log.datajob.prod`.
- **Clé Albert :** savoir si les evals utilisent la même clé ou le même quota que la production. Les commentaires de `evals/3-scenarios/judge.ts` le laissent penser. Les evals du lundi sont prévues à 4 h UTC, mais les six dernières ont démarré entre 12 h 34 et 20 h 37 UTC et ont duré de 30 minutes à 2 h 20. Si le quota est partagé, elles peuvent provoquer des erreurs 429 en pleine journée : le bandeau dirait vrai, puisque les utilisateurs les subissent aussi, mais la cause serait chez nous. Il faudrait alors une clé à part ou un autre horaire, dans un autre ticket.
- **Metabase :** prévenir l'équipe qui le gère de l'arrivée de `mesure_sonde_albert`, et vérifier que son compte de lecture voit la table.

## Limites connues

- Si la sonde elle-même s'arrête, le bandeau se masque mais personne n'est prévenu. Le trou se voit dans `mesure_sonde_albert`.
- Si Albert est déjà lent pendant les 5 premiers jours, la référence est faussée vers le haut. Le bouton du panel administrateur permet de la refaire.
- La sonde lit peu et écrit beaucoup : un ralentissement qui ne toucherait que la lecture des longs contextes lui échappe.

## Laissé au constructeur

- Les noms des classes et des fichiers, dans les conventions du module `albert`.
- Le calcul de la médiane en SQL ou en TypeScript.
- La façon de simuler Albert et l'heure dans les tests.
- Réutiliser `Notice` ou écrire un composant à la taille des bandeaux du chat.
