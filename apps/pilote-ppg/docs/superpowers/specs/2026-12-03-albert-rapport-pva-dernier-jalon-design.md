# PR 7 : Albert et rapport PVA, dernière VA depuis le dernier jalon

Date : 2026-12-03
Statut : à valider par Triko.
Plan parent : PR 7 du plan « Suppression du mandat : plan des PR » (2026-12-02, non commité).

## Pourquoi

La PR 11 supprime `indicateur_territoire.valeur_actuelle_mandat` et `date_valeur_actuelle_mandat`. Avant cela, l'app doit cesser de les lire. Ces deux colonnes jouent le rôle de « dernière valeur d'avancement connue ». La règle du chantier (Triko) : cette dernière VA vient du **dernier jalon**, `indicateur_territoire_jalon` trié par `jalon` décroissant, une seule ligne. Ce n'est ni le jalon de bascule, ni celui de la page.

## Ce qui change

Trois usages passent sur le dernier jalon :

| Usage | Code | Ce qu'on lit aujourd'hui | Où c'est affiché |
|---|---|---|---|
| Albert, indicateurs à compléter | `GetIndicateursNonAJourQuery` | `date_valeur_actuelle_mandat` | colonne « Dernière VA » du tableau et export CSV. Le modèle ne reçoit pas cette date. |
| Albert, PVA en cours | `GetPvaEnCoursQuery`, outil `getPvaEnCours` | VA du **jalon de bascule** | colonnes « Valeur d'avancement » et date du tableau des PVA, export CSV. Le modèle ne lit que le total. |
| Mail hebdomadaire des PVA (modèle Brevo n°4) | `PrismaIndicateurTerritoireValeurEvenementRepository.recupererLesPropositionsEnCoursParChantierIds` | `valeur_actuelle_mandat`, `date_valeur_actuelle_mandat` | `valeur_avancement` et `date_valeur` de chaque proposition. Triko a vérifié dans Brevo que ces champs sont affichés. |

L'outil PVA d'Albert ne lisait pas le mandat. Il entre dans cette PR par décision de Triko (2026-12-03), pour que la valeur affichée à côté d'une proposition soit la même partout : page chantier (PR 6), mail et Albert. La spec PIL-2031 (2026-11-30) avait choisi le jalon par défaut : ce choix est abandonné.

## Effet visible

- **Aujourd'hui, aucun.** Sur la base démo (copie de prod du 2026-11-20), le dernier jalon donne la même valeur et la même date que le mandat pour les 108 000 lignes de `indicateur_territoire`, valeurs vides comprises. Le jalon 2026 est à la fois le dernier jalon et le jalon de bascule.
- Les jalons sont cumulatifs : le jalon N reprend la dernière VA connue jusqu'à la fin de l'année N (sur le jalon 2026, 13 599 VA sont datées de 2025). Le dernier jalon reste donc la dernière VA quand le jalon 2027 apparaît.
- **PVA d'Albert, chaque année entre le 1er janvier et la date de bascule** : sans ce changement, Albert afficherait la VA de fin d'année précédente alors que la page chantier et le mail afficheraient une VA plus récente. Après ce changement, les trois concordent.
- **Cas limite, PVA d'Albert** : un indicateur qui a un jalon N-1 mais pas de jalon N affichait « Non renseignée ». Il affichera la VA du jalon N-1. Ce cas n'existe pas en base : chaque ligne a tous les jalons de 2022 à 2026.

## Approches

| | Approche | Pour | Contre |
|---|---|---|---|
| **A, retenue** | Un select partagé `derniereValeurSelect` (valeur et date) dans `indicateurNonAJour.ts`, le module que les requêtes d'Albert partagent déjà. Les trois requêtes d'Albert l'utilisent. Le mail garde son propre select. | La règle « dernier jalon » est écrite une fois pour Albert, à l'endroit d'où vient le besoin (`GetTerritoiresNonAJourQuery`). | Deux écritures de la règle (Albert, mail). |
| B | Le select écrit en ligne dans chaque requête. | Aucun couplage. | Quatre copies de la même règle. |
| C | Un utilitaire commun à tous les modules, réutilisé aussi par la PR 6. | Une seule écriture. | La PR 6 est menée en parallèle et lit les jalons qu'elle charge déjà. Le module des PVA n'importe rien de `chantiers` aujourd'hui. |

## Conception

- **`indicateurNonAJour.ts`** : exporter `derniereValeurSelect = { orderBy: { jalon: "desc" }, take: 1, select: { valeur_actuelle: true, date_valeur_actuelle: true } } as const`.
- **`GetTerritoiresNonAJourQuery`** : sa constante privée disparaît au profit de l'export. Les résultats ne changent pas : la valeur est lue en plus de la date, sans être utilisée.
- **`GetIndicateursNonAJourQuery`** : `indicateur_territoire_jalon: derniereValeurSelect` remplace `date_valeur_actuelle_mandat`. `dateDerniereValeur` vaut la date du premier jalon renvoyé, au format ISO, sinon `null`.
- **`GetPvaEnCoursQuery`** :
  - `includeEvenement` devient une constante ; sa relation `indicateur_territoire_jalon` prend `derniereValeurSelect` au lieu de `{ where: { jalon } }` ;
  - `execute` ne prend plus de `jalon` ;
  - la doc de `valeurAvancement` dit « au dernier jalon » au lieu de « au jalon demandé ».
- **`getPvaEnCours.ts`** : l'outil ne calcule plus le jalon de bascule. Les imports de `getAnneeDateDeBascule` et `configuration` partent.
- **Rapport PVA** : le select imbriqué de `indicateur_territoire` lit `indicateur_territoire_jalon: { orderBy: { jalon: "desc" }, take: 1, select: { valeur_actuelle: true, date_valeur_actuelle: true } }` au lieu des deux colonnes mandat. Le formatage ne change pas : entier tel quel ou une décimale, date `DD/MM/YYYY`, chaîne vide et `null` sans valeur.
- Aucun contrat, aucun composant client, aucune description d'outil ne change.

## Tests

Chaque test réécrit échoue avant le changement. Les jalons sont insérés dans l'ordre croissant : sans le tri, la requête renverrait le plus ancien.

- **`GetIndicateursNonAJourQuery.integration.test.ts`**, premier test : Finistère reçoit une date mandat divergente (`2024-01-01`, commentaire « déprécié : ignoré au profit de la date du dernier jalon ») et des jalons 2025 (`2025-06-01`) puis 2026 (`2026-01-01`). La ligne attendue ne change pas (`2026-01-01`). La date mandat d'Ille-et-Vilaine (ligne à jour, donc exclue) est retirée.
- **`GetPvaEnCoursQuery.integration.test.ts`** : le test « donne la valeur d'avancement du jalon demandé » devient « donne la dernière valeur d'avancement connue, et null sans jalon » :
  - un indicateur avec des jalons 2025 (30) puis 2026 (41) donne 41 ;
  - un indicateur avec un seul jalon 2025 donne 30 (aujourd'hui : `null`) ;
  - un indicateur sans jalon donne `null`.

  Le paramètre `jalon` disparaît de tous les appels, ainsi que la constante `JALON`.
- **`getPvaEnCours.unit.test.ts`** : « interroge tous les territoires accessibles par défaut » n'attend plus de `jalon`. La constante `JALON` et ses imports partent s'ils ne servent plus.
- **`PrismaIndicateurTerritoireValeurEvenementRepository.integration.test.ts`**, `#recupererLesPropositionsEnCoursParChantierIds` :
  - premier test : une VA mandat divergente (99 au `2022-01-01`, commentaire « déprécié : ignoré ») et des jalons 2023 (40 au `2023-06-01`) puis 2024 (50,5 au `2024-06-01`). Les assertions ne changent pas (`01/06/2024`, `50.5`) ;
  - tests du filtre par statut et du dernier événement : les colonnes mandat sont remplacées par un jalon de mêmes valeur et date. Assertions inchangées ;
  - test des indicateurs non publiés : les colonnes mandat sont retirées (aucune ligne attendue).
- **`GetTerritoiresNonAJourQuery.integration.test.ts`** : inchangé. La fixture « déprécié » (l.379) reste jusqu'à la PR 11. Elle prouve que le mandat est ignoré, et la suppression de la colonne l'emportera. La PR 4 garde des fixtures du même genre.
- Vérification : lint de pilote-ppg, tests unitaires et d'intégration des fichiers touchés, puis toute la suite serveur. Pas d'evals (passe globale de Triko avant merge). Aucun e2e ne couvre ces chemins.

## Hors périmètre

- Page chantier et `PrismaIndicateurRepository` (PR 6). Cette PR ne touche pas ce fichier : pas de conflit avec les PR 3 et 6.
- `IndicateurSQLRepository.ts:108-111` (rapport détaillé) : lit le mandat sans l'afficher, prévu dans la PR 8.
- `evals/seeds.ts:65` : écrit le mandat, prévu dans la PR 11.
- dbt : `exposition/indicateur/indicateur_territoire.sql:41,43` (PR 12), `barometre/tous_indicateurs.sql:77` (PR 10).
- Le `!` de `formaterDate(...)!` sur la date du rapport, alors que la valeur peut être `null` : inchangé.

## Livraison

Branche empilée sur la PR 6 (#2856, `claude/pva-derniere-va-dernier-jalon-37e542`), à la demande de Triko. Elle n'en dépend pas fonctionnellement. Une PR, scope `ppg`, sans ticket Jira, type `refactor` (aucun effet visible aujourd'hui). Commit et PR sur demande de Triko.

La PR 6 applique la même règle dans `PrismaIndicateurRepository` (`trouverDernierJalon`, en mémoire). Elle doit garder le jalon de la page et le dernier jalon issus de la même relation, ce qu'un `select` Prisma ne permet pas : elle ne peut donc pas reprendre `derniereValeurSelect`.
