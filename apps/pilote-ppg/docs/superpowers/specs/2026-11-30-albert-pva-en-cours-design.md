# PVA en cours dans l'assistant : un outil, un résumé, un tableau

Ticket : PIL-2031 (« [Assistant IA PILOTE] Lister et détailler les PVA en cours
sur mon périmètre »). Repart de `dev` (b5da645c1). Calqué sur
`get_indicateurs_a_completer` (spec du 2026-11-05,
`2026-11-05-albert-indicateurs-a-mettre-a-jour-design.md`).

## Intention

Un utilisateur veut retrouver dans l'assistant toutes les propositions de valeur
d'avancement (PVA) en attente de décision sur son périmètre, pour repérer celles
qui demandent un suivi, sans interroger chaque indicateur et chaque territoire.
Aujourd'hui, l'assistant ne sait que :

- signaler qu'un chantier a des PVA (`get_chantiers_signales`, catégorie
  « Proposition de valeur d'avancement »), à partir d'un compteur dbt ;
- raconter l'historique des événements d'un indicateur sur un territoire
  (`get_historique_indicateur`, `type_filtre: "PROPOSITIONS"`), sans motif, sans
  source, sans auteur.

Le principe, repris des indicateurs à compléter : **le code calcule et affiche ;
le modèle choisit le périmètre puis rédige à partir d'un résumé court.** Le
détail de chaque PVA s'affiche toujours dans un tableau sous la réponse, et le
modèle ne le lit jamais.

Volumes relevés sur `pilote_demo` le 2026-11-25 : 303 PVA en cours (19 en
région, 284 en département, aucune au national), sur 42 chantiers ; motif au
90e centile à 221 caractères ; âge médian 589 jours.

## Objectifs

1. Lister les PVA en cours du périmètre de l'utilisateur, sans exiger un
   identifiant d'indicateur ou un territoire.
2. Préciser la recherche par chantier, indicateur ou territoire.
3. Montrer, pour chaque PVA, dans un tableau : chantier, indicateur, territoire,
   valeur d'avancement et sa date, valeur proposée et sa date d'application, unité,
   date de proposition, état de traitement, motif, source et méthode de calcul,
   auteur. Toute information absente est affichée « Non renseigné(e) ».
4. Relier chaque ligne à la page du chantier, sur le bon territoire.
5. Depuis les chantiers signalés sur le volet PVA, proposer d'un clic la liste
   des PVA.
6. Proposer aux profils non territoriaux deux prompts sur l'accueil de
   l'assistant.
7. Éviter que le modèle confonde les outils qui touchent aux PVA.

## Non-objectifs (PR suivantes)

- **Outil de détail d'une PVA désignée** (indicateur × territoire), qui
  restituera motif, valeurs et source au modèle. Le critère du ticket « à partir
  de la liste, une demande de détail restitue les informations de la bonne
  proposition » est reporté à cette PR. À signaler au PO.
- **Ancre par indicateur sur la page chantier** : identifiant par bloc
  d'indicateur, ouverture de la rubrique repliée, déroulé de la ligne PVA. Elle
  servira aussi au tableau des indicateurs à compléter, qui n'a aucun lien
  aujourd'hui.
- Renommer `proposer_suites` : écarté (coût sur les conversations conservées
  365 jours, risque jugé faible).

## Anti-objectifs

- Le modèle reçoit un nom, un identifiant ou une référence d'auteur. **Les
  auteurs ne sont jamais transmis au modèle**, ni dans le résumé, ni dans une
  consigne, ni par l'historique rejoué.
- L'assistant affiche sur l'auteur plus que PILOTE n'en montre.
- Le modèle répond tantôt avec le détail, tantôt avec un résumé, selon un seuil
  que l'utilisateur ne voit pas (option B écartée, voir Approches).
- Le modèle additionne lui-même des nombres de PVA.
- Une PVA hors des droits de l'utilisateur apparaît, même comptée.

## Contraintes

- **PVA en cours** : une PVA est un flux indicateur × territoire × date de
  valeur. Elle est en cours quand le dernier événement `PROPOSITION_VALEUR_*` de
  ce flux (tri `ordre` desc) est `CREEE`, `MODIFIEE` ou `ACCUSEE_RECEPTION`.
  C'est la règle du modèle dbt `int_propositions_valeurs` (`DISTINCT ON
(indic_id, territoire_code, date_valeur)`), qui alimente le signalement, de
  `recupererLesPropositionsEnCoursParChantierIds` (rapport des propositions) et
  de `estPropositionEnCours` (`EvenementsSurDate.ts`, une date à la fois) ; les
  trois partagent depuis la relecture du 2026-11-30 les listes de
  `TypeEvenement.ts` (`PROPOSITION_TYPES_EVENEMENT_EN_COURS`, `_CONTENU`). La
  page chantier (`recupererPropositionValeurAvancement`) prend, elle, le dernier
  événement toutes dates confondues : on ne la suit pas, pour rester cohérent
  avec le signalement. Acceptées, acceptées avec modification, refusées,
  supprimées et ignorées sont exclues. En pratique, au plus une PVA en cours par
  indicateur × territoire sur `pilote_demo` le 2026-11-25, mais le garde-fou de
  création ne l'interdit qu'après la date effective : la requête ne doit pas le
  supposer.
- **Filtres du rapport des propositions** : `indicateur_territoire.est_applicable
= true`, indicateur et chantier `PUBLIE`, en plus des accès.
- **Contenu d'une PVA dont la réception est accusée** : valeur, motif, source,
  auteur et date de proposition viennent du dernier événement `CREEE` ou
  `MODIFIEE` du même flux. La date de l'accusé vient de l'événement
  `ACCUSEE_RECEPTION`.
- **Clé stockée** : `donnees_complementaires.motif` et
  `donnees_complementaires.source_donnee_methode_calcul` (snake_case en base, le
  domaine l'appelle `sourceDonneeEtMethodeCalcul`).
- **Valeur d'avancement** : `indicateur_territoire_jalon.valeur_actuelle` et
  `date_valeur_actuelle` au jalon par défaut (`getAnneeDateDeBascule(new Date(),
configuration().dateBasculeAffichageValeursAnneePrecedente)`, celui des autres
  outils de l'assistant). `valeur_actuelle_mandat` et
  `date_valeur_actuelle_mandat` sont dépréciés (Triko), même si les modales PVA
  de la page chantier les affichent encore. Pas de ligne pour ce jalon →
  « Non renseignée ». Unité : `indicateur_identite.unite_mesure`.
- **Auteur dans PILOTE** : l'infobulle de la page chantier montre
  « Prénom Nom » à quiconque voit l'indicateur ; service et fonction n'apparaissent
  que dans les modales d'action ; l'e-mail jamais.
- **Accès** : chantiers et territoires accessibles en lecture, indicateurs
  publiés (`statut: PUBLIE`).
- **Signalement PVA** : `get_chantiers_signales` lit le compteur
  `chantier_territoire.nombre_propositions_valeur_actuelle`, recalculé au
  datajob. Au national, il compte les régions et départements ; en région, la
  région et ses départements ; en département, le département.
- **Evals avant/après** : on mesure les suites que la PR peut toucher sur `dev`
  avant d'y toucher, puis après, pour détecter les régressions (voir Evals).

## Approches

### Ce que le modèle reçoit

|       | Approche                                        | Pour                                                                     | Contre                                                        |
| ----- | ----------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| **A** | Résumé seul, toujours ; détail dans le tableau  | Comportement stable et prévisible, identique aux indicateurs à compléter | Une demande de détail (« quel motif ? ») renvoie au tableau   |
| B     | Détail au modèle sous un seuil fixé par le code | Répond aux demandes ciblées                                              | L'utilisateur ne sait jamais s'il aura le détail ou le résumé |
| C     | Un second outil de détail                       | Deux outils aux sorties simples                                          | Un outil de plus à aiguiller                                  |

**Choix de Triko : A maintenant, C dans une PR suivante.** B est écarté parce
que la même question donnerait tantôt un détail, tantôt un résumé.

### Mise en page du tableau

Maquettes : `.superpowers/brainstorm/56205-1796030192/content/tableau-pva.html`.

|       | Mise en page                                           | Pour                                                   | Contre                               |
| ----- | ------------------------------------------------------ | ------------------------------------------------------ | ------------------------------------ |
| **A** | 5 colonnes, détail en dépliant la ligne                | Tout se lit en entier, y compris le motif et la source | Un clic par ligne pour lire le motif |
| B     | 6 colonnes, motif sur deux lignes, source en infobulle | Le motif se lit d'un coup d'œil                        | Source visible au survol seulement   |

**Choix de Triko : A.** B reste en réserve si l'usage montre qu'on veut lire le
motif sans cliquer.

## Décisions

1. Nouvel outil `get_propositions_en_cours`. Le modèle reçoit un résumé ; le tableau
   complet s'affiche sous la réponse.
2. Auteurs jamais transmis au modèle.
3. Aiguillage :

   | Demande                                                                                                                                                                            | Outil                                                                     |
   | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
   | Chantiers signalés, en alerte, à surveiller                                                                                                                                        | `get_chantiers_signales`, avec une suite vers `get_propositions_en_cours` |
   | Lister ou compter les PVA en cours, « à traiter », « en attente de décision », par chantier, indicateur ou territoire ; « quels chantiers ont des PVA ? » (décision du 2026-11-30) | `get_propositions_en_cours`                                               |
   | Le sort des propositions d'un indicateur sur un territoire (acceptée, refusée, quand)                                                                                              | `get_historique_indicateur` (`PROPOSITIONS`)                              |
   | Comment proposer ou traiter une PVA, qui peut l'accepter                                                                                                                           | `consulter_centre_aide`                                                   |
   | La carte des PVA d'un chantier                                                                                                                                                     | tableau de bord                                                           |
   | VA non à jour, indicateurs à mettre à jour                                                                                                                                         | `get_indicateurs_a_completer`                                             |

4. `proposer_suites` garde son nom.
5. Lien de chaque ligne : page du chantier sur le territoire de la PVA, sans
   ancre (abandonnée le 2026-11-30 : les sections de la page chantier arrivent
   après la navigation, Next ne trouve pas l'ancre sur une page non encore
   chargée).
6. Suite depuis les chantiers signalés : proposée par le modèle, sur une
   consigne de la sortie quand une PVA ressort (voir 4., décision du
   2026-12-01).
7. Deux prompts sur l'accueil, pour tout profil absent de `profilsTerritoriaux`.
8. Tableau : mise en page A.
9. Le sigle « PVA » n'est jamais écrit par l'assistant (décision du
   2026-12-01). Comme la météo (PIL-1900, D1), il disparaît de tout ce que lit
   le modèle, sans règle de rédaction ni critère d'eval : l'outil devient
   `get_propositions_en_cours`, les champs `nombre_propositions` et
   `sans_proposition_en_cours`, et les descriptions parlent de propositions. Une
   seule ligne du prompt système garde le sigle, pour que « PVA » soit compris
   dans une demande. L'interface suit (« Propositions de valeur d'avancement en
   cours »).

## Conception

### 1. Requête `GetPvaEnCoursQuery`

`src/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery.ts`, exportée par
le module `chantiers` comme `GetIndicateursNonAJourQuery`.

Entrée : `{ chantierIds: string[]; territoireCodes: string[]; indicateurIds?: string[] }`
(mêmes filtres que `GetIndicateursNonAJourQuery`, résolus par
`resoudreAccesIndicateurs`).

Sortie, une ligne par PVA en cours :

```ts
type LignePvaEnCours = {
  chantierId: string;
  chantierNom: string;
  indicateurId: string;
  indicateurNom: string;
  unite: string | null;
  maille: $Enums.Maille;
  territoireCode: string;
  territoireNomAffiche: string; // « 29 - Finistère »
  valeurAvancement: number | null; // au jalon par défaut
  dateValeurAvancement: string | null; // ISO, au jalon par défaut
  valeurProposee: number;
  dateValeurProposee: string; // ISO, le mois auquel la proposition s'applique
  dateProposition: string; // ISO, date_creation du dernier CREEE ou MODIFIEE
  etat: "EN_ATTENTE" | "RECEPTION_ACCUSEE";
  dateReceptionAccusee: string | null; // ISO
  motif: string | null;
  sourceDonneeEtMethodeCalcul: string | null;
  auteur: string | null; // « Prénom Nom », comme PILOTE
};
```

Une requête SQL brute (`$queryRaw`) avec `DISTINCT ON (indic_id,
territoire_code, date_valeur)` sur les événements `PROPOSITION_VALEUR_*`, comme
dbt, est probablement la plus simple ; le constructeur choisit. Filtres :
ceux du rapport des propositions (`est_applicable`, indicateur et chantier
publiés) et les accès. Tri : chantier, indicateur, territoire, date de valeur.
Une ligne par flux en cours : clé `indicateur × territoire × date de valeur`
pour le tableau et le CSV.

### 2. Outil `get_propositions_en_cours`

`src/server/albert/tools/getPvaEnCours.ts`, sur le modèle de
`getIndicateursACompleter.ts`, sans la demande de précision VA/VI/VC.

Entrée : `chantier_ids`, `indicateur_ids`, `perimetre`, repris tels quels de
`socleValeursIndicateurs.ts` (périmètre par défaut `TOUS_TERRITOIRES`, jamais le
territoire courant de la session sauf s'il est nommé).

Exécution :

1. `resoudreAccesIndicateurs` ; `sans_resultat` → renvoie les champs d'accès.
2. `GetPvaEnCoursQuery` et `GetTerritoiresIdentiteQuery` (nom du périmètre).
3. Renvoie `{ resume, detail, ...champsAcces }`.

`toModelOutput` (fichier `sortiePvaEnCours.ts`, sans dépendance serveur, importé
par l'interface comme `sortieIndicateursACompleter.ts`) retire `detail` et
ajoute la consigne de tableau quand il y a au moins une PVA.

**Résumé**, une seule forme :

```jsonc
{
  "perimetre": "tous vos territoires",
  "nombre_pva": 303,
  "chantiers": [
    {
      "chantier": "CH-012 · Déployer le réseau France Services",
      "nombre_pva": 3,
      "indicateurs": [
        {
          "indicateur": "IND-245 · Nombre de France Services labellisées",
          "nombre_pva": 2,
        },
      ],
    },
  ],
  "sans_pva_en_cours": ["CH-018"], // demandés explicitement, sans PVA en cours
}
```

- Les nombres (`nombre_pva` global, par chantier et par indicateur) sont
  calculés par le code : contrairement aux indicateurs à compléter, chaque PVA
  est distincte et la somme a un sens. Le modèle n'additionne rien.
- Relecture du 2026-11-30 : l'essentiel seulement. Plus de nombres par maille
  ni de `dont_reception_accusee` ; le tableau porte le reste.
- Aucun nom de territoire, aucune date, aucun motif, aucun auteur.
- `sans_pva_en_cours` couvre aussi l'écart avec le signalement : un chantier
  signalé dont la PVA a été acceptée depuis le dernier datajob est dit « sans
  PVA en cours ».

**Détail**, pour l'interface seulement :
`{ perimetre, lignes: LignePvaEnCours[] }` (champs en snake_case comme
`LigneACompleter`).

**Description** (points à couvrir, rédaction au constructeur) :

- définition : PVA en attente de décision de la direction de projet, y compris
  celles dont elle a accusé réception ;
- les nombres de PVA sont calculés par l'outil (total, par chantier, par
  indicateur) ;
- pas de consignes de rédaction (retirées à la relecture du 2026-11-30) : la
  consigne de tableau de la sortie suffit ;
- `sans_pva_en_cours` : aucune PVA en attente de décision, jamais « aucune
  donnée » ;
- liste vide : réponse définitive, sans rappel ni clarification ;
- champs d'accès : mêmes consignes que `get_indicateurs_a_completer` ;
- ne l'utilise pas pour : les chantiers signalés, en alerte, à surveiller →
  `get_chantiers_signales` ; l'historique des propositions d'un indicateur →
  `get_historique_indicateur` ; comment proposer ou traiter une PVA →
  `consulter_centre_aide` ; la fraîcheur des VA →
  `get_indicateurs_a_completer`.

### 3. Tableau `TableauPvaEnCours`

`src/client/components/_commons/ChatUI/TableauPvaEnCours.tsx`, affiché par
`AssistantMessage` sous la réponse comme `TableauIndicateursACompleter`, sur le
même socle (`DataTable`, `table.Filters` en `layout="compact"`, `<details>`,
débord `@5xl:-mx-16`).

- En-tête : « PVA en cours · {périmètre} · n propositions · n chantiers »,
  bouton « Exporter ».
- Recherche (territoire, indicateur) et « Regrouper par » (chantier par
  défaut ; indicateur, territoire).
- Colonnes (design revu le 2026-11-30, maquette en artefact) : chevron de
  dépliage (colonne dédiée, gris, bleu une fois ouvert ; même icône que les
  lignes de groupe, `IconeDepliage`) · Indicateur
  (code en petit au-dessus du nom sur trois lignes au plus ; le code du chantier
  seulement hors regroupement par chantier) · Territoire · Valeur d'avancement →
  proposée (l'unité, sauf le pourcentage — unité « pourcentage », toute casse —
  qui suit les nombres, et les mois en dessous : « 12/2025 » ou
  « 11/2025 → 12/2025 ») · Proposée le (jj/mm/aaaa) · État (badge « En attente » ou « Réception accusée »). Pas d'écart
  affiché entre les valeurs (écarté par Triko).
- Ligne dépliée, sans répéter les valeurs : motif et source et méthode de calcul
  en paragraphes, puis un pied « Proposée par {auteur} » (« · réception
  accusée le {date} » s'il y a lieu ; « Auteur non renseigné » sans auteur ;
  la date de proposition est sur la ligne) et le lien bleu « Voir l'indicateur sur la page
  chantier » vers `/chantier/{chantierId}/{territoireCode}`, sans ancre (nom
  accessible complété de l'indicateur et du territoire).
- « Non renseigné(e) » en gris italique pour toute information absente.
- Export CSV : toutes les colonnes et tous les champs du détail.

### 4. Suite depuis les chantiers signalés

Décision de Triko du 2026-12-01 : sans aide, le modèle ne propose que rarement
le détail des PVA après les chantiers signalés ; la suite imposée par le code
de la PR stackée #2820 (libellé et périmètre calculés, fusion côté client) est
trop lourde, et le périmètre n'est pas nécessaire.

Quand au moins un chantier signalé ressort avec la catégorie
`estEnAlertePossedePropositionsValeurAvancement`, la sortie de
`get_chantiers_signales` porte une `consigne` : « Pour cette réponse : des
chantiers sont signalés pour une proposition de valeur d'avancement ; avec
proposer_suites, propose en premier le détail de leurs propositions de valeur
d'avancement en cours, s'il n'est pas déjà affiché. » « Pour cette
réponse » la borne : la sortie est rejouée aux tours suivants, comme la
consigne des encarts (relecture du 2026-12-01).

- Le modèle rédige la suite comme les autres : objet, territoire, chantiers
  ciblés par la demande. `get_propositions_en_cours` ajoute seul les départements d'une
  région.
- La requête ne renvoie que les catégories interrogées : pas de consigne quand
  la demande excluait les PVA.
- Rien côté client, pas de `toModelOutput` : l'interface n'affiche pas la
  consigne.

Approches envisagées :

| Approche                                | Pour                                                                 | Contre                                                                                                  |
| --------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| **Consigne dans la sortie** (retenue)   | quelques lignes ; arrive quand le modèle choisit, seulement si utile | reste un choix du modèle                                                                                |
| Exemple dans le prompt système          | aucun code                                                           | lu à chaque échange (contexte 18 763 / 20 000) ; le modèle doit repérer seul la catégorie               |
| Bouton fixe côté client (#2820 allégée) | toujours affiché                                                     | garde la fusion avec les suites du modèle ; le modèle peut proposer la même suite sous un autre libellé |

### 5. Prompts de l'accueil

Dans `scenariosTerritoire.ts`, un groupe « Suivi des données » avec deux
scénarios en envoi direct (`mode: "send"`) :

- « Quelles sont les propositions de valeur d'avancement à traiter ? »
- « Quels indicateurs doivent être mis à jour ? »

Affiché pour les profils de `profilsCodes` absents de `profilsTerritoriaux` :
DITP_ADMIN, DITP_PILOTAGE, PR, PM_ET_CABINET, CABINET_MTFP,
CABINET_MINISTERIEL, DIR_ADMIN_CENTRALE, SECRETARIAT_GENERAL, DIR_PROJET,
EQUIPE_DIR_PROJET. Une liste positive écarte les profils hérités
`RESPONSABLE_REGION` et `RESPONSABLE_DEPARTEMENT`, territoriaux mais absents de
`profilsTerritoriaux` (et de `profilsCodes`). Cela vaut que l'utilisateur ait
les scénarios DITP ou « coordinateur » : il faut transmettre le profil (ou un
booléen) à `scenariosTerritoireDITP` et `scenariosTerritoireCoordinateur`
depuis `BasePageAccueilLayout`. Pas sur la page
chantier, où « les PVA à traiter » se lirait comme celles du chantier courant.

Le second prompt déclenche la demande de précision VA/VI/VC de
`get_indicateurs_a_completer` : c'est voulu.

### 6. Prompt système et descriptions

Dans `systemPrompt.ts` :

- « Le métier PILOTE » : définir la PVA (valeur d'avancement proposée par un
  territoire, en attente de décision de la direction de projet, qui peut
  accuser réception, accepter, accepter avec modification ou refuser).
- « Comprendre la demande » : « PVA », « propositions de valeur
  d'avancement », « à traiter », « en attente de décision » → `get_propositions_en_cours`,
  jamais `get_indicateurs_a_completer` : « PVA » n'est pas « VA » ; « quels
  chantiers ont des PVA ? » → `get_chantiers_signales`.
- « Exemples » : une ligne pour chacun des deux cas ci-dessus.

Dans les descriptions d'outils :

- `get_chantiers_signales` : les chantiers qui ont des PVA, le détail des PVA
  par indicateur ou territoire → `get_propositions_en_cours`.
- `get_historique_indicateur` : `type_filtre: "PROPOSITIONS"` pour l'historique
  des propositions d'un indicateur sur un territoire, pas pour toute question
  sur les PVA ; les PVA en cours → `get_propositions_en_cours` ; retirer « qui a modifié
  cette valeur ? », l'outil ne renvoie aucun auteur.
- `get_indicateurs_a_completer` : les propositions de valeur d'avancement →
  `get_propositions_en_cours`.

### 7. Câblage

`module.ts` (albert) et `AssistantIA.ts` : enregistrer l'outil.
`PiloteUIMessage.ts` : typer la part `tool-get_propositions_en_cours`.
`SourcesConsultees.tsx` : libellé « PVA en cours ».

## Tests

- Intégration, `GetPvaEnCoursQuery` : `CREEE`, `MODIFIEE`, `ACCUSEE_RECEPTION`
  inclus ; `ACCEPTEE`, `ACCEPTEE_AVEC_MODIFICATION`, `REFUSEE`, `SUPPRIMEE`,
  `IGNOREE_*` exclus ; contenu tiré du dernier `CREEE`/`MODIFIEE` quand la
  réception est accusée ; deux dates de valeur sur un même indicateur ×
  territoire, l'une refusée, l'autre en cours → une ligne ; indicateur ou
  chantier non publié, indicateur non applicable exclus ; filtres chantier,
  territoire, indicateur ; motif ou source absents → `null`.
- Unitaires, outil et résumé : accès refusé, chantiers ou indicateurs non
  accessibles, `sans_pva_en_cours`, nombres par chantier et par indicateur,
  `toModelOutput` sans `detail` et sans aucune donnée d'auteur. Pas de tests sur
  le texte des descriptions ou du prompt : les evals mesurent l'aiguillage.
- Unitaires, `get_chantiers_signales` : `consigne` présente dès qu'un chantier
  ressort avec la catégorie PVA, absente sinon (pas de test sur son texte).
- Client : un test d'intégration du tableau, comme
  `TableauIndicateursACompleter.integration.test.tsx` (ligne dépliée, « Non
  renseigné », lien) ; le CSV en unitaire comme `csvIndicateursACompleter`.

## Evals

### Protocole avant/après

1. **Avant**, sur `dev` (b5da645c1), sans aucune modification : passage des
   suites impactées ci-dessous, résultats JSON gardés
   (`evalite run … --outputPath`).
2. **Après**, sur la branche finie : mêmes suites, mêmes fichiers d'eval
   qu'avant (les nouveaux cas sont mesurés à part), pour comparer à
   périmètre égal.
3. **Puis** les nouveaux cas et la nouvelle suite.
4. Comparaison suite par suite et cas par cas ; toute baisse au-delà du bruit
   entre essais est examinée (trace du cas) avant de conclure.

### Suites impactées

| Suite                          | Pourquoi                                                                    |
| ------------------------------ | --------------------------------------------------------------------------- |
| `2.2 getChantiersSignales`     | description modifiée, consigne de suite, « quels chantiers ont des PVA ? »  |
| `2.2 getHistoriqueIndicateur`  | description recadrée (PVA, « qui a modifié »)                               |
| `2.2 getIndicateursACompleter` | « VA » / « PVA » dans le prompt système, description modifiée               |
| `2.2 getChantiers`             | frontière chantiers signalés / en retard, description des signalés modifiée |
| `2.2 getEvolutionIndicateur`   | frontière évolution / historique, description de l'historique modifiée      |
| `2.3 clarifyWithChoices`       | clarifications de `get_indicateurs_a_completer`, nouvel outil dans le jeu   |
| `2.4 consulterCentreAide`      | « À quoi sert une PVA ? » doit rester au centre d'aide                      |
| `3.3 casFrontiere`             | frontière centre d'aide / données                                           |
| `3.4 suites`                   | consigne de suite vers les PVA après les chantiers signalés                 |
| `3.4 valeursACompleter`        | scénarios des indicateurs à compléter                                       |
| `3.5 questionsDeSuivi`         | suites de conversation sur les mêmes outils                                 |

Écartées : les synthèses, comparaisons, tableaux de bord et `3.6-personnes`,
qu'aucun changement ne touche hors du prompt système commun.

### Nouveaux cas

- Nouvelle suite `evals/2-tools/2.2-donnees/getPvaEnCours.eval.ts` : demande
  globale, par chantier, par territoire, « à traiter », aucune PVA, hors
  droits, auteur jamais cité.
- Cas d'aiguillage ajoutés à `getChantiersSignales` (signalements dont les PVA ;
  « quels chantiers ont une PVA en attente ? » vers `get_propositions_en_cours`), `getHistoriqueIndicateur` (historique d'une proposition vs PVA en
  cours) et `getIndicateursACompleter` (« VA » vs « PVA »).
- Un cas dans `3.4 suites` : chantiers signalés dont un pour une PVA → le
  détail de leurs PVA en cours proposé en suite, sans appeler
  `get_propositions_en_cours` d'office. Un critère mécanique « Suite vers les PVA »
  vérifie que la première suite parle des PVA dès que la sortie porte la
  consigne : sans lui, toute suite passait. Pas lancé pendant le développement
  : mesuré à la passe globale.

## Couverture du ticket

| Critère d'acceptation                                      | Ici                                                                                |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Les deux préprompts pour les profils concernés             | Oui (5.)                                                                           |
| Demande globale sans identifiant préalable                 | Oui                                                                                |
| Seules les PVA en attente de décision, avec ou sans accusé | Oui (1.)                                                                           |
| Demande de détail restituant la bonne proposition          | **Reportée** à l'outil de détail ; en attendant, dans le tableau                   |
| Restriction chantier ou territoire conservée pour la suite | Par les règles de références du prompt système ; pleinement avec l'outil de détail |
| Gros volume → tableau directement                          | Tableau toujours affiché                                                           |
| Aucune PVA → dit explicitement ; rien hors droits          | Oui                                                                                |
| Ligne → ancre de l'indicateur sur le bon territoire        | Page chantier et territoire ; **ancre reportée**                                   |

## Choix faits par Claude, à vérifier

1. **Auteur en « Prénom Nom » dans le détail**, et non par identifiant résolu
   par l'interface comme les auteurs de commentaires (proposé dans la
   conversation). La mention de personne affiche l'e-mail en infobulle, ce que
   PILOTE ne montre pas pour une PVA ; le CSV a aussi besoin du nom. Le détail
   n'atteint jamais le modèle (`toModelOutput`), mais le nom est stocké dans la
   conversation.
2. **Règle du flux de dbt** (indicateur × territoire × date de valeur) et
   filtres du rapport des propositions, plutôt que la règle de la page chantier.
3. **Totaux calculés par le code** dans le résumé (global, par chantier, dont
   réception accusée).
4. **Texte de la consigne de suite** (4.) : « en premier » pour que le détail
   des PVA passe avant une autre suite, « s'il n'est pas déjà affiché » pour le
   cas où le modèle a déjà appelé `get_propositions_en_cours` dans la même réponse. Le
   principe (consigne dès qu'un chantier ressort avec la catégorie PVA) est la
   décision de Triko.
5. **Liste positive des profils** pour les prompts.
6. **Auteurs aussi stockés dans `llm_calls.transcript`** (relevé à la relecture
   finale) : `Albert.saveLlmCall` sérialise les résultats bruts des outils, détail
   compris ; le nom de l'auteur est donc visible dans la vue admin des
   conversations. Le modèle ne le lit toujours pas.
7. **« NAT-FR » seul traité comme tous les territoires** dans `get_propositions_en_cours`
   (ajouté après la relecture et les evals) : aucune PVA n'existe au national, et
   une réponse vide y serait prise pour définitive. De même, **une région seule
   est interrogée avec ses départements** (2026-11-30), comme le signalement en
   région : presque toutes les PVA sont départementales.
8. **Sans territoire nommé, tous les territoires de l'utilisateur**, y compris
   pour « quels chantiers ont des PVA ? » : le territoire sélectionné sur
   l'accueil n'est pas repris, contrairement aux chantiers signalés.

## Laissé au constructeur

Rédaction exacte des descriptions et consignes, icônes des prompts, largeurs de
colonnes, ordre des colonnes du CSV, forme de la requête SQL, noms des fichiers
de test.
