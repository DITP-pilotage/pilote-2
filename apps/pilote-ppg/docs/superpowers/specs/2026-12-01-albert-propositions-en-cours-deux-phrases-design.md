# Propositions en cours : une réponse en deux phrases au-dessus du tableau

Date : 2026-12-01 · Taille : petite modification · Base : `dev` (après #2804)

## Intention

Sur `get_propositions_en_cours`, l'assistant écrit aujourd'hui un tableau résumé (chantier, nombre de propositions, indicateurs avec leur nombre), puis l'interface affiche le tableau détaillé, replié. Le résumé redit ce que le tableau détaillé montre déjà : il n'apporte rien.

La réponse voulue :

> En Bretagne et ses départements, vous avez 10 propositions de valeur d'avancement en cours. Le tableau ci-dessous en donne le détail.
>
> *(tableau détaillé, affiché ouvert)*

## Objectifs, non-objectifs, anti-objectifs

- Objectif : deux phrases, toujours, quelle que soit la question : le total sur le périmètre, puis le renvoi au tableau.
- Objectif : le tableau détaillé est visible sans clic sous la réponse.
- Non-objectif : l'aiguillage. « Quels chantiers ont une proposition en attente ? » va toujours à `get_propositions_en_cours` ; c'est le tableau qui répond.
- Non-objectif : le tableau des indicateurs à mettre à jour, qui reste replié.
- Anti-objectif : que le modèle énumère des chantiers ou des indicateurs, sous quelque forme que ce soit.

## Décisions de Triko

- **Toujours deux phrases**, y compris pour « quels chantiers… » ou une liste demandée. Le modèle ne reçoit plus que le total : il ne peut plus nommer un chantier, ni en relance (« et le deuxième chantier ? »), ni dans une suite. Compromis accepté.
- **Approche A** (ci-dessous) : le modèle rédige les deux phrases, guidé par une consigne.

## Approches

- **A. Le modèle rédige, guidé par une consigne (retenue).** Il reçoit le total et le libellé du périmètre, avec une consigne qui donne le modèle des deux phrases. Il nomme le vrai périmètre avec la bonne tournure (« En Bretagne et ses départements », « Dans le Nord », « Sur le CH-018 »). Une région seule étant interrogée avec ses départements, il est utile que la phrase le dise. Risque : de petites variations de formulation, limitées puisqu'il n'a qu'un nombre en main.
- **B. Le code écrit la phrase, le modèle la recopie.** Texte et pluriel figés, mais le libellé du périmètre est une liste (« CH-018, Nord ») qui ne se glisse pas dans une phrase : il aurait fallu « Sur le périmètre demandé » à la lettre, et une phrase écrite par le code pour chaque cas particulier.
- **Écartée : le modèle n'écrit que le renvoi**, l'en-tête du tableau affichant déjà le total. Contraire à la forme voulue.

## Ce qui change

1. **Ce que lit le modèle** (`resumePvaEnCours.ts`, `sortiePvaEnCours.ts`) : `perimetre`, `nombre_propositions`, `sans_proposition_en_cours` s'il y a lieu, les champs d'accès, et la consigne quand le total est positif. Plus de `chantiers` ni d'`indicateurs`. `pvaEnCoursVersModele` choisit ses champs un par un : les conversations enregistrées avant gardent `resume.chantiers` dans leur sortie, et leur rejeu ne doit pas le montrer au modèle. La « réponse brute » de `SourcesConsultees` passe par la même fonction et suit d'elle-même.
2. **La consigne** remplace `CONSIGNE_TABLEAU_PVA` : deux phrases, la première avec le nombre de propositions en cours sur le périmètre nommé avec sa tournure naturelle, la seconde qui renvoie au tableau affiché sous la réponse ; rien d'autre, ni chantier, ni indicateur, ni tableau. Préfixée « Pour cette réponse : », comme celle de `get_chantiers_signales`, pour qu'elle ne s'applique pas aux tours suivants au rejeu.
3. **La description de l'outil** : la ligne « Les nombres de propositions sont calculés par l'outil : au total, par chantier et par indicateur » ne garde que le total. Le reste de la description et l'aiguillage ne bougent pas.
4. **Le prompt système** : l'exemple « Quels chantiers ont une proposition de valeur d'avancement en attente en Normandie ? » dit qu'« il donne les chantiers et leur nombre de propositions » ; il dira que le tableau affiché les donne.
5. **Le tableau** (`TableauPvaEnCours.tsx`) : plus de `<details>` ni de « Afficher le détail » ; filtres et tableau s'affichent directement sous l'en-tête. Le commentaire du composant (« replié sous la réponse ») suit.
6. **Les tests** : le test unitaire de `getPvaEnCours` (forme du résumé et de la vue modèle) et le test d'intégration du tableau (il clique sur « Afficher le détail »).

## Mes choix, à vérifier à la lecture

- **Le tableau perd son repli** plutôt que de passer en `<details open>` : un « Afficher le détail » sur un tableau déjà ouvert serait trompeur, et un libellé qui bascule ajoute un état pour peu de gain. Chaque réponse sur les propositions occupe donc jusqu'à 28 rem dans le fil.
- **Une phrase de plus pour les cas particuliers** : un chantier ou un indicateur demandé sans proposition (`sans_proposition_en_cours`), ou hors du périmètre de l'utilisateur. Sans elle, l'utilisateur ne saurait pas pourquoi son chantier manque au tableau.
- **Total à zéro** : inchangé. Pas de tableau, une seule phrase qui dit qu'aucune proposition n'est en cours sur le périmètre.
- **Pas de nombre de chantiers dans la phrase** : l'en-tête du tableau l'affiche déjà, c'est le même doublon que celui qu'on retire.
- **Evals** : pas de scénario de forme (décision de Triko). L'eval de l'outil (`2.2-donnees/getPvaEnCours.eval.ts`) ne juge que le choix de l'outil et ne change pas.

## Laissé au builder

- Le texte exact de la consigne, dans l'esprit ci-dessus.
- Le ticket Jira et le nom de la branche (depuis `dev`).
