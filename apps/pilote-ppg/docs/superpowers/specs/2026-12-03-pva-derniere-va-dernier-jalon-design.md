# PVA : la dernière valeur d'avancement vient du dernier jalon

Date : 2026-12-03
Statut : validée par Triko le 2026-12-03
PR 6 du plan « Suppression du mandat » (`docs/superpowers/plans/2026-12-02-suppression-mandat-plan-pr.md`, non commité).

## Pourquoi

Les colonnes `indicateur_territoire.valeur_actuelle_mandat` et `date_valeur_actuelle_mandat` seront supprimées en base (PR 11). L'appli ne doit donc plus les lire.

Dans le parcours de proposition de valeur d'avancement (PVA) de la page chantier, ces deux colonnes jouent le rôle de « dernière valeur d'avancement connue ». Elles servent à :

- afficher ou masquer la ligne PVA, bouton « Proposer » compris ;
- remplir les modales (valeur importée, dernière date, valeurs par défaut, règles de saisie) ;
- calculer les statuts de proposition : on écarte les propositions antérieures à la dernière VA.

## Objectifs

- La dernière VA (valeur et date) vient du **dernier jalon** de l'indicateur sur le territoire.
- Le champ exposé au client s'appelle enfin ce qu'il est : `derniereValeurAvancement` et `dateDerniereValeurAvancement`.
- Quatre dates fausses des modales PVA sont corrigées (commit séparé).

## Non-objectifs

- Albert et le mail hebdomadaire des PVA (PR 7).
- Les autres lectures du mandat dans les mêmes fichiers : `avancement.global`, `valeurCible`, `dateValeurCible`, `proposition.tauxAvancement` (`taux_avancement_mandat_proposition`), le select de `recupererPourExports` (l.201-205). C'est du code mort, traité en PR 8.
- Une validation serveur de la date de proposition : la règle « date ≥ dernière VA » n'existe que côté client, et le reste.

## Anti-objectifs

- Un changement de statut, d'affichage ou de mail PVA sur les données actuelles. Hors corrections de dates, la PR doit être iso.
- Le jalon de la page ou le jalon de bascule comme source de la dernière VA (voir ci-dessous).

## Règle : quel jalon

**Dernier jalon** : le jalon de plus grande année parmi ceux de l'indicateur sur ce territoire, pris tel quel (pas de repli sur un jalon plus ancien si sa VA est vide). C'est la règle d'Albert (`GetTerritoiresNonAJourQuery.ts:24`).

**À valider avec le PO** : la description de PR doit le dire explicitement.

Pourquoi ni le jalon de la page, ni le jalon de bascule :

- Le jalon de la page change avec la navigation : la dernière VA dépendrait de l'année consultée.
- Le jalon de bascule (`getAnneeDateDeBascule`) diffère du dernier jalon entre le 1er janvier et la date de bascule (31 janvier par défaut). Exemple au 15 janvier 2027, avec une VA de 120 datée de 01/2027 et une VA de 100 datée de 12/2026 :
  - dernier jalon (2027) et mandat : 120 (01/2027) ;
  - jalon de bascule (2026) : 100 (12/2026). La modale proposerait 100, on pourrait proposer pour 12/2026, et les propositions de 12/2026 déjà dépassées resteraient signalées.

Données de référence (base démo, copie de prod du 2026-11-20, lecture seule) : le dernier jalon donne la même valeur et la même date que le mandat sur **108 000 lignes sur 108 000**, nulls compris. dbt crée un jalon par année jusqu'à l'année en cours (`jalons_a_etudier`) et y reporte la dernière VA (`get_last_vaca_jalon`) : l'égalité tient aussi en janvier.

## Approches

| Approche | Ce qu'elle fait | Compromis |
|---|---|---|
| **A. Renommer de bout en bout (retenue)** | `valeurAvancementMandat` → `derniereValeurAvancement`, `dateValeurAvancementMandat` → `dateDerniereValeurAvancement` dans les types, le contrat, les repositories et le client. | Une quinzaine de fichiers. Le nom dit la vérité, et la PR 8 n'a plus rien à faire sur ce champ. |
| B. Garder les noms, changer la source côté serveur | Seul `PrismaIndicateurRepository` change. | Petit diff, mais un champ « Mandat » porterait une donnée de jalon jusqu'à la PR 8, qui repasserait sur tout le client. |
| C. Ajouter les nouveaux champs à côté | Le client bascule, la PR 8 supprime les anciens. | Doublons temporaires, sans gain sur A. |

Triko a choisi A.

## Conception

### Types et contrat

Renommer les deux champs dans :

- `src/server/chantiers/domain/DetailsIndicateurs.ts` (type `DetailsIndicateur`) ;
- `src/shared/indicateur/DetailsIndicateur.interface.ts` (type `DétailsIndicateur`) ;
- `src/server/chantiers/app/contrats/DetailsIndicateursTerritoireContrat.ts`.

Types inchangés : `number | null` et `string | null`.

### `PrismaIndicateurRepository`

Une petite fonction pure trouve le dernier jalon d'une liste (`PrismaIndicateurTerritoireJalon[]` → l'élément de plus grande année, ou `undefined`). Elle ne dépend pas de l'ordre de chargement : on ne touche pas à l'ordre des `include`, dont dépend `listeValeursCiblesAnnuelles`.

**`calculerStatutsProposition`** reçoit la date de la dernière VA en paramètre (`Date | null`) au lieu de lire `indicateurRow.date_valeur_actuelle_mandat`. Le reste de la méthode ne change pas : même filtre (`toISODate(date_valeur) >= toISODate(dateDerniereVA)`), même retour anticipé si la date est nulle.

**`recupererDetailsParChantierIdEtTerritoire` → `convertirEnDetailsIndicateurs`** : la requête charge déjà tous les jalons (`indicateur_territoire_jalon: true`). On calcule le dernier jalon, on passe sa date à `calculerStatutsProposition`, et on remplit :

- `derniereValeurAvancement` : `valeur_actuelle` du dernier jalon, sinon `null` ;
- `dateDerniereValeurAvancement` : `formatDate(date_valeur_actuelle)`, comme aujourd'hui pour le mandat.

**`récupérerDétailsTerritoirePourUnIndicateur` → `convertirEnDetailsIndicateursTerritoires`** : la requête ne charge aujourd'hui que le jalon de la page (`where: { jalon }`). Changements :

- charger tous les jalons de l'indicateur ;
- jalon de la page : `find((j) => j.jalon === jalon)` au lieu de `.at(0)`. La méthode de conversion reçoit donc le jalon en paramètre ;
- `listeValeursCiblesAnnuelles` reste limitée au jalon de la page (iso) ;
- dernière VA comme ci-dessus, avec le format actuel de cette méthode (`toLocaleString()`, à garder tel quel pour rester iso).

Cette méthode alimente la cartographie PVA, le compteur PVA d'Albert et la comparaison territoriale de la page chantier.

### `IndicateurSQLRepository` (rapport détaillé)

Les deux champs valent `null`, comme `proposition` et les statuts y valent déjà `null` « uniquement pour le typing ». Le rapport détaillé n'affiche aucune ligne PVA (vérifié : son `IndicateurBloc` n'importe aucun composant PVA). Cela retire deux lectures du mandat.

### Client

Renommage seul, sans changement de libellé :

- `IndicateurPropositionValeur.tsx:54` : la ligne PVA disparaît si `derniereValeurAvancement` est nulle ;
- `IndicateurBloc.tsx:276` : condition d'affichage de `LignesPropositionValeurAvancement` (oubliée par le plan) ;
- `ModalePropositionValeurAvancement.tsx`, `useModalePropositionValeurAvancement.ts` (variables locales comprises : `moisDateValeurAvancementMandat`, `valeurAvancementMandat`) ;
- `ModaleAccepterPropositionValeurAvancement.tsx`, `ModaleAccuserReceptionPropositionValeurAvancement.tsx`, `ModaleSuppressionValeurAvancement.tsx`.

### Corrections de dates (commit séparé)

Les trois premières prennent `proposition.dateValeurAvancement` (format `MM/YYYY`), comme les modales d'acceptation et d'accusé de réception. La quatrième prend le mois choisi dans le formulaire :

1. **Modale de proposition, en modification** : la date sous « Valeur modifiée » (l.286-292) affiche la dernière VA. Or la valeur modifiée porte sur le mois de la proposition, affiché juste au-dessus.
2. **Modale de suppression** : la valeur proposée est datée de la dernière VA, aux deux étapes (l.139-146 et l.211-216).
3. **Modale d'acceptation, récapitulatif « acceptée avec modification »** (l.303-306) : la date est celle de la VA du jalon de la page. Or le serveur enregistre la valeur à la date de la proposition (`useModaleAccepterPropositionValeurAvancement.ts:159`). Ce bug ne vient pas du mandat.
4. **Modale de proposition, récapitulatif de l'étape 2** (l.372-375) : la ligne « Valeur d'avancement proposée le … : X (date) » affiche la date de la VA du jalon de la page, au lieu du mois choisi (`reactHookForm.getValues("moisValeurAvancement")`, déjà affiché l.384). Ce bug ne vient pas du mandat non plus. C'était une suite notée de PIL-1930.

Quand l'effet est visible :

- corrections 1 et 2 : quand la date de la proposition diffère de la dernière VA. C'est le cas si le flag `NEXT_PUBLIC_FF_PVA_VALEUR_DIFFERENTE` est allumé (choix du mois), ou si un import arrive après la proposition. Le flag est éteint par défaut, en e2e et en test ;
- corrections 3 et 4 : en plus, dès que la page affiche un autre jalon que le dernier (une année passée, par exemple). La ligne PVA et ses modales s'affichent quel que soit le jalon de la page, donc la date fausse apparaît même flag éteint.

## Règles métier : ce qui change et ce qui ne change pas

- **Statuts de proposition** : même règle, nouvelle source. Identique sur les données actuelles.
- **Affichage de la ligne PVA et du bouton « Proposer »** : même condition, nouvelle source.
- **Règles de saisie de la modale** (mois ≥ dernière VA, valeur différente pour le même mois) : mêmes règles, nouvelle source.
- **Mails Brevo** : aucun changement. Aucun envoi du parcours (création, modification, acceptation, refus, accusé de réception, suppression) ne lit le mandat. Le mail hebdomadaire relève de la PR 7.
- **Seul changement de comportement** : les quatre dates corrigées.

Cas limites (0 occurrence en base aujourd'hui) :

- indicateur sans aucun jalon : dernière VA nulle, ligne PVA masquée, comme avec un mandat nul ;
- VA datée d'une année future : le mandat la verrait, pas le dernier jalon tant que l'année n'est pas commencée.

## Tests

**Intégration, `PrismaIndicateurRepository.integration.test.ts`** :

- Une quinzaine de tests de statuts posent `date_valeur_actuelle_mandat` : 7 fixtures dans `#recupererDetailsParChantierIdEtTerritoire`, une dizaine de tests dans `#récupérerDétailsTerritoirePourUnIndicateur`. Dans ces tests, on retire la fixture mandat et on porte la date sur le dernier jalon. Plusieurs ont déjà un jalon à la même date. Sans fixture mandat, ces tests échouent tant que le code lit encore le mandat.
- Le test « sans PVA » (l.2535) asserte `valeurAvancementMandat` et sa date : il passe sur les nouveaux noms. DEPT-01 n'y a aucun jalon : il faut lui en ajouter un qui porte 10 au 06/05/2025, à la place de la fixture mandat.
- Nouveaux tests, pour chacune des deux méthodes (leurs chargements de jalons diffèrent) :
  - **dernier jalon, pas jalon de la page, pas mandat** : jalon de la page 2025 avec une VA ancienne, jalon 2026 avec une VA récente, mandat à une troisième valeur. On attend la valeur et la date du jalon 2026. Une proposition datée entre les deux VA est écartée des statuts ;
  - pour `récupérerDétailsTerritoirePourUnIndicateur` seulement : les champs du jalon de la page (`valeurAvancement`, `valeurCibleAnnuelle`, `avancement.annuel`, `listeValeursCiblesAnnuelles`) viennent toujours du jalon de la page, malgré le chargement de tous les jalons.

**Client** : aucun test n'existe sur les modales PVA. Les corrections de dates remplacent une source par une autre, sur une ligne chacune. Pas de nouveau test client (voir les choix ci-dessous). On vérifie dans le navigateur, avec une proposition dont la date diffère de la dernière VA.

**e2e `tests/proposition-valeur-avancement.spec.ts`** : inchangé. Il doit passer : dans le seed, le dernier jalon (2026) de IND-021 à IND-024 porte la même VA que le mandat. Comme le dernier jalon ne dépend pas de la date de bascule, il ne cassera pas au 31 mars 2027. On demande à Triko avant de lancer l'e2e.

**Lint** : `pnpm exec dotenv run -f .env.test -- pnpm lint` (pas de `.env` dans le worktree).

## Branche et PR

- Développement depuis `dev`. À l'ouverture, la PR sera sans doute empilée sur #2854 (PR 5) : prévoir un rebase. La PR 5 modifie `convertirEnDonneeIndicateur` et la PR 3 `récupérerHistoriquePourExports`, dans le même fichier : conflits mineurs attendus.
- Titre au format des PR 1 à 5 : `fix(ppg): …`, sans ticket Jira.
- La description dit :
  - que le dernier jalon est **à valider avec le PO**, avec l'exemple de janvier ;
  - quelles dates sont corrigées, et quand l'effet est visible ;
  - que statuts et mails ne changent pas.
- Ni commit ni PR sans la demande de Triko.

## Choix laissés au builder

- Le nom et l'emplacement de la fonction « dernier jalon » (fonction locale au fichier du repository, a priori).
- L'ordre des commits, tant que les corrections de dates sont dans un commit à part.

## Choix faits pendant le cadrage, à vérifier en relisant

- `IndicateurSQLRepository` remplit les deux champs à `null` plutôt que de lire le dernier jalon.
- `listeValeursCiblesAnnuelles` de `récupérerDétailsTerritoirePourUnIndicateur` reste limitée au jalon de la page.
- Les deux formats de date existants (`formatDate` d'un côté, `toLocaleString()` de l'autre) sont gardés tels quels.
- Pas de test client pour les corrections de dates ; vérification dans le navigateur.
- Les fixtures mandat sont retirées des tests de statuts, pour que ces tests prouvent le changement de source.
