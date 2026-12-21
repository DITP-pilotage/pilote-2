# http-catcher

Outil de poste de développement : il reçoit des requêtes HTTP à la place d'un service externe,
les garde dans une base à lui et les affiche en direct.

Il sert d'abord à recetter le tracking Matomo. `stats.beta.gouv.fr` n'affiche un envoi qu'après
son archivage quotidien : on fait un essai, on attend le lendemain. Ici, on clique dans l'app et
l'envoi apparaît une seconde plus tard, décodé (page vue ou événement, catégorie, action, nom,
dimensions). Rien ne part vers le vrai Matomo pendant l'essai.

Le module est indépendant de pilote-ppg et de kpilote : il n'importe aucun de leurs paquets, et
rien ne l'importe.

## Lancer

```bash
# 1. La base du module (une fois, elle garde l'historique entre deux lancements)
docker compose up -d          # dans apps/http-catcher

# 2. Le serveur, depuis la racine du dépôt
pnpm dev:http-catcher
```

L'écran est sur <https://http-catcher.localhost>. Le domaine en HTTPS est fourni par
[portless](https://www.npmjs.com/package/portless), comme pour les autres apps.

La base écoute sur `127.0.0.1:5436`. Pour changer de port, copier `.env.example` en `.env`.

## Lire l'écran

L'écran se lit de haut en bas, du chiffre au détail. Tout porte sur la fenêtre choisie en haut
(5 min, 30 min, 1 h ou 24 h) et sur la source filtrée.

- **Chiffres clés** : requêtes, événements, pages vues et doublons de la fenêtre, chacun avec son
  allure en mini-graphique.
- **Débit** : une barre par tranche de temps, empilée par type. Cliquer une barre liste les
  requêtes de cette tranche ; recliquer la libère.
- **Événements les plus fréquents** et **Sources** : cliquer une ligne filtre la liste (et, pour
  une source, tout l'écran).
- **Requêtes** : la liste en direct. Une ligne qui arrive se signale un instant. « Mettre en
  pause » fige l'écran le temps de lire ; les requêtes reçues entre-temps attendent la reprise.

Un **doublon** est un envoi identique à un autre reçu moins d'une seconde avant (même source,
même méthode, même chemin, mêmes paramètres à l'anti-cache `rand` près, même corps). C'est le
signe d'un double envoi : composant monté deux fois, double clic, écouteur posé en double.

Les chiffres sont calculés en base, pas sur les 500 lignes affichées : ils restent justes sur
24 heures.

## Brancher une app

Une requête adressée à `https://http-catcher.localhost/in/<source>/…` est enregistrée, quels que
soient sa méthode et son chemin, puis reçoit un `204`. `<source>` est un nom libre en minuscules,
chiffres et tirets : il sert à filtrer l'écran.

### pilote-ppg

Dans `apps/pilote-ppg/.env`, puis relancer `pnpm dev:ppg` :

```bash
NEXT_PUBLIC_MATOMO_URL=https://http-catcher.localhost/in/ppg
NEXT_PUBLIC_MATOMO_SITE_ID=1
NEXT_PUBLIC_RECORD_ANALYTICS=true
```

### kpilote-webapp

Dans `apps/kpilote-webapp/.env`, puis relancer `pnpm dev:kpilote-webapp` :

```bash
VITE_MATOMO_URL=https://http-catcher.localhost/in/kpilote
VITE_MATOMO_SITE_ID=1
VITE_ANALYTICS_ENABLED=true
```

kpilote-webapp n'émet en développement que parce que l'URL pointe sur un hôte `localhost`.

### Rien n'arrive ?

- Les deux émetteurs restent muets si le navigateur active Do Not Track.
- La console du navigateur dit pourquoi : `[analytics] actif` ou `[analytics] inactif`, avec la
  raison.
- Si l'écran affiche « La base du catcher ne répond pas », le conteneur n'est pas lancé.

### Un autre service

Tout service dont l'URL se configure peut être capté de la même façon :

```bash
curl -X POST 'https://http-catcher.localhost/in/essai/v3/smtp/email' -d '{"to":"x"}'
```

Une requête qui n'est pas un envoi Matomo est affichée brute : méthode, chemin, paramètres,
en-têtes, corps.

## Limites

- Local uniquement : pas de script `build` ni `start`, le module ne tourne que par le serveur de
  dev et ne se déploie pas.
- Les dimensions Matomo sont affichées par numéro (`dim 3`), pas par nom.
- Les en-têtes sensibles (`authorization`, `cookie`, et tout nom contenant `key`, `token` ou
  `secret`) sont remplacés par `***` avant l'écriture.
- Le corps est gardé en texte et coupé à 1 Mo.
- Pas de purge automatique : le bouton « Vider » supprime une source, ou tout.
- Une requête captée avant l'arrivée de l'écran de suivi n'est jamais marquée doublon.
- Au-delà de 100 000 requêtes dans la fenêtre, les chiffres portent sur les plus récentes, et
  l'écran le dit.

## Thème

`src/theme.css` est une copie à l'identique de `packages/kpilote-ui/theme.css`, et
`src/client/lib/charts/chartTheme.ts` reprend celui de kpilote-webapp : l'écran parle la même
langue visuelle que kpilote sans importer aucun de ses paquets. Pour resynchroniser, recopier
ces fichiers ; ce qui est propre au catcher vit dans `src/index.css`.

## Commandes

```bash
pnpm -F @pilote/http-catcher test    # Vitest
pnpm -F @pilote/http-catcher lint    # oxlint, tsc, prettier --check
```
