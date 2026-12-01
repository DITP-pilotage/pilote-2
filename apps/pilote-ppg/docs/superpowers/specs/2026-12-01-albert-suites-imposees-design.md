# Suites imposées après un outil de l'assistant

Date : 2026-12-01. Reprise de la PR #2820 (PIL-2031), stackée sur #2817.

## Intention

La PR #2820 impose un bouton « Détaille les PVA en cours… » après
`get_chantiers_signales` : le code décide et rédige la suite, l'interface
l'affiche quoi que fasse le modèle. Le mécanisme est câblé en dur dans l'outil
(`suite_pva`, `toModelOutput`), dans l'interface (`suitesAffichees` cherche
nommément `tool-get_chantiers_signales`) et nulle part dans les evals.

On veut le même effet pour n'importe quel outil, sans toucher à l'outil :
ajouter une suite imposée, c'est écrire une règle et l'enregistrer. Un seul cas
aujourd'hui : chantiers signalés → PVA en cours.

## Objectifs, non-objectifs, anti-objectifs

- **Objectifs** : suite décidée et rédigée par le code, affichée sans dépendre
  du modèle ; une règle par outil, outil intact ; même comportement dans la
  route, les evals (`AssistantIA.generateText`) et les conversations stockées.
- **Non-objectifs** : d'autres règles que celle des PVA ; une règle qui
  croise plusieurs outils du tour ; une suite imposée formulée par le modèle ;
  renommer `proposer_suites`.
- **Anti-objectifs** : une suite imposée qui n'apparaît que si le modèle
  appelle un outil ; un écart entre ce que voit l'interface et ce que jugent les
  evals ; une réponse d'outil cassée à cause de sa suite.

## Contraintes

- `proposer_suites` garde son nom et sa forme (conversations gardées 365 jours).
- Deux suites au plus sous une réponse (`NOMBRE_MAX_SUITES`).
- Ce que l'interface et les evals importent reste sans dépendance serveur.
- `suite_pva` n'existe dans aucune conversation stockée (#2820 non fusionnée) :
  on le remplace librement.

## Approches

- **A. Champ commun dans la sortie des outils** : chaque outil remplit lui-même
  `suites_imposees` dans son `execute`. Le moins de code, mais l'outil porte la
  règle.
- **B. Règles centrales, outils intacts (retenue par Triko)** : un registre
  `outil → règle`, appliqué par une enveloppe autour de `execute` et
  `toModelOutput` dans `AssistantIA`. Plus de mécanique (injection des
  dépendances des règles, outils d'encart qui streament), mais une suite
  imposée s'ajoute sans ouvrir l'outil.
- Écartées : écrire la suite dans le flux de la route (les evals passent par
  `generateText`, pas par la route, et ne la verraient pas) ; la faire passer
  par `proposer_suites` (l'affichage dépendrait du modèle qui l'appelle).

## Conception

### La règle

```ts
type SuiteImposee = {
  label: string; // le bouton, et la demande renvoyée au clic
  sujet: string; // ce que lit le modèle, ex. « le détail des PVA en cours »
};

type RegleSuitesImposees<INPUT, OUTPUT> = (params: {
  input: INPUT;
  output: OUTPUT;
}) => Promise<SuiteImposee[]>;
```

Le registre est une fabrique résolue par le conteneur `albert`, comme les
outils : elle reçoit les dépendances des règles (`GetTerritoiresIdentiteQuery`)
puis le contexte d'accès (`territoiresAccessibles`, `chantiersAccessibles`), et
rend `{ [nomOutil]: règle }`.

### L'enveloppe

`AssistantIA.construireTools` applique le registre aux outils ; seuls ceux qui
ont une règle sont enveloppés. Route et evals partagent ce setup.

- **`execute`** : appelle l'original, passe sa sortie à la règle, garde les
  suites éligibles (`suitesEligibles` : sans doublon, sans reprendre une
  question déjà posée) et les ajoute en `suites_imposees`. Sans suite, la
  sortie est rendue telle quelle. Pour un `execute` qui streame (les encarts),
  les résultats intermédiaires passent tels quels, puis le dernier est rendu une
  fois de plus avec ses suites.
- **`toModelOutput`** : retire `suites_imposees` avant l'original (ou le rendu
  JSON par défaut), puis ajoute une consigne par suite, « Une suite vers
  {sujet} est affichée par l'interface : ne la propose pas toi-même. » : clé
  `consigne_suite` dans un résultat JSON, ligne ajoutée à un résultat texte. Le
  modèle ne lit jamais le libellé, comme dans #2820.

### L'affichage

Une seule fonction `suitesAffichees`, sans dépendance serveur, prend les
sorties d'outils du message (`{ toolName, output }`) : les suites imposées de
toutes les sorties dans l'ordre, puis celles du dernier `proposer_suites`, sans
doublon (libellés normalisés comme dans `suitesEligibles`), deux au plus.
`AssistantMessage`, l'événement `response.suites` et les evals
(`evals/3-scenarios/evidence.ts`) l'utilisent : le juge voit enfin la suite
imposée.

### La règle des PVA

Même comportement que #2820, déplacé hors de l'outil : dès qu'un chantier
ressort avec la catégorie PVA, libellé par maille (France : toutes les régions
et tous les départements ; région : la région et ses départements ;
département : ce département), chantiers cités seulement si la demande en
ciblait (ceux de `chantier_ids` accessibles), sujet « le détail des PVA en
cours ». La sortie de l'outil ne porte que des libellés de catégories : la règle
compare avec `libelleCategorieSignalement` de la catégorie PVA.

`get_chantiers_signales` revient à son état de #2817 : ni `suite_pva`, ni
`messages`, ni `GetTerritoiresIdentiteQuery`, ni `toModelOutput`.

## Choix de Claude, à vérifier

1. Une règle ne voit que son outil (entrée, sortie) et le contexte d'accès ;
   l'éligibilité est faite par l'enveloppe.
2. Une règle qui échoue ne casse pas l'outil : l'erreur est journalisée, la
   sortie rendue sans suite.
3. Le champ s'appelle `suites_imposees`, la clé de consigne `consigne_suite`.
4. Les outils qui streament sont pris en charge dès maintenant (les encarts
   sont les candidats les plus probables).
5. Non traité, comme aujourd'hui : une réponse qui affiche à la fois des choix
   (`clarify_with_choices`) et des suites.

## Laissé au constructeur

- Emplacement et nom des fichiers (proposition : `server/albert/suitesImposees/`).
- Tests : enveloppe (ajout, absence, éligibilité, `toModelOutput` JSON, texte
  et par défaut, outil qui streame, règle en échec), règle des PVA (les cas de
  #2820), `suitesAffichees` (ordre, doublon, plafond, vide). Pas de test sur le
  texte de la consigne.
- Mise à jour de la section 4 de `2026-11-30-albert-pva-en-cours-design.md` et
  de la description de #2820.
- Pas d'evals pendant le développement : la passe globale avant merge les
  refera.
