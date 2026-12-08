# Bloc « Cible » de la fiche et de la carte indicateur : design

Date : 2026-11-27
Tickets : PIL-2038 (story), sous-tâches PIL-2075 et PIL-2076
Périmètre : `apps/kpilote-webapp`, `packages/kpilote-ui`
Branches : `feat/PIL-2075-fiche-cible` depuis `dev`, puis `feat/PIL-2076-barre-hachuree` empilée dessus. Une PR par sous-tâche.

## Objectif

Sur la fiche indicateur, on doit lire d'un coup d'œil le taux de progression, la valeur cible et son échéance, sans les confondre, y compris quand l'indicateur est lui-même un pourcentage. La carte indicateur le fait depuis PIL-2069. La fiche affiche encore un bloc « Progression » gris, avec la date sur une seconde ligne, et le masque quand il n'y a pas de cible.

Ce chantier aligne la fiche sur la carte, puis donne aux deux un état visible quand une cible existe sans taux calculable.

## Hors périmètre

- Distinguer « Pas de cible attendue » et « Cible attendue non renseignée » : dépend de PIL-2004.
- Toute évolution de l'API. Aucun champ n'est ajouté.
- Afficher une cible renseignée quand l'indicateur n'a encore aucune valeur (voir « Limite connue »).
- Calculer le taux des indicateurs à la baisse : PIL-1777.

## Approches

1. **Un seul composant `IndicateurCible` pour la fiche et la carte (retenue).** Il reçoit la cible ou `null` et rend les trois états : taux, sans taux, sans cible. `IndicateurCardCible` et `IndicateurProgression` fusionnent, et les props `label`, `tone` et `compact`, qui n'auraient plus qu'une valeur, disparaissent. La fiche et la carte ne peuvent plus diverger.
2. **Garder `IndicateurProgression` et recopier l'état vide dans la fiche.** Moins de fichiers touchés, mais deux copies de l'état « sans cible » et des props qui ne servent plus à rien.
3. **Un composant dans `kpilote-ui`.** Écarté : le bloc parle d'objectif et d'unité d'indicateur, ce n'est pas un composant générique.

## Décisions

1. **L'échéance reste au format mois/année**, « 12/2026 ». Le « au 31/12/2026 » des maquettes est une erreur de maquette (confirmé le 2026-11-27). L'API renvoie de toute façon `dateCible` tronquée au mois. La ligne s'écrit « Objectif : 69,2 % · 12/2026 », comme sur la carte aujourd'hui, sur une seule ligne.
2. **Le bloc s'intitule « Cible » partout**, barre en bleu primary, taux en bout de ligne de titre au-dessus de la barre, comme sur la carte.
3. **Sans cible, le bloc garde sa place** avec une barre vide et « Cible non renseignée » (à la place de « Pas de cible »), sur la fiche comme sur la carte.
4. **Une cible à zéro est une cible renseignée** : l'API renvoie alors un point avec `tauxProgression: null`, donc l'état « sans taux ».
5. **Pour une modalité sélectionnée, la fiche continue de masquer le bloc** : l'objectif porte sur « Tous », l'afficher prêterait l'objectif de l'ensemble à la modalité (confirmé le 2026-11-27). Une progression par modalité sera étudiée plus tard.
6. **Sans taux calculable (PIL-2076), la barre est rouge hachurée sur toute sa largeur.** Livré avant PIL-1777 (décidé le 2026-11-30) : l'API ne calcule aucun taux pour un indicateur à la baisse tant que PIL-1777 n'est pas livré, donc tous les indicateurs à la baisse dotés d'une cible prennent cette barre rouge en attendant. Le « - » reste à la place du taux, aucun « 0 % » n'apparaît, l'objectif et son échéance restent affichés. L'état est annoncé une seule fois aux lecteurs d'écran, par la barre (« Progression vers l'objectif non calculable ») ; le « - » leur est masqué. C'est une proposition, les maquettes ne prévoient pas encore cet état.
7. **La hachure vit dans `ProgressBar` (kpilote-ui)** : `value` accepte `null`, qui rend la piste hachurée sans indicateur. Ce n'est alors plus une `progressbar` pour un lecteur d'écran, qui l'annoncerait comme un chargement en cours, mais une image avec son libellé. Les couleurs viennent des tokens `red-marianne` et `red-marianne-tinted` du thème, par l'utilité `bg-hatched-red-marianne` déclarée dans `theme.css`. Aucune couleur en dur.

## Découpage

### PR 1 : PIL-2075, fiche alignée sur la carte

- `components/indicateurs/IndicateurCible.tsx` : remplace `IndicateurCardCible.tsx` et `IndicateurProgression.tsx`. Prop `cible: { tauxProgression: number | null; valeurCible: number; dateCible: string } | null`, plus `unite`. Les deux modèles d'API (`DernierTauxProgressionApiModel` pour la carte, `TauxProgressionPointApiModel` pour la fiche) portent ces trois champs.
- `IndicateurAvancement.tsx` (carte) et `IndicateurSynthesePanel.tsx` (fiche) appellent `IndicateurCible`.
- Dans la fiche, le bloc s'affiche toujours hors modalité : avec le dernier point de taux, ou dans l'état « Cible non renseignée ».
- Dans cette PR, l'état « sans taux » reste celui d'aujourd'hui : « - » et pas de barre.

### PR 2 : PIL-2076, barre rouge hachurée

- `ProgressBar` : `value: number | null` et rendu hachuré.
- `theme.css` : l'utilité de hachure.
- `IndicateurCible` : la barre hachurée dans l'état « sans taux ».

## Limite connue

Les routes de taux ne renvoient un point que s'il existe un objectif **et** au moins une valeur. Un indicateur dont la cible est saisie mais qui n'a encore aucune valeur affichera donc « Cible non renseignée », sur la fiche comme sur la carte. La carte a déjà ce défaut avec « Pas de cible ». Le corriger demande de lire les objectifs à part, donc une évolution de l'API par lot : à traiter après ce chantier, avec PIL-2004 qui revoit ces états (décidé le 2026-11-27).

## Vérification

`pnpm -F @pilote/kpilote-webapp lint` et `test`, `pnpm -F @pilote/kpilote-ui lint`. Pas de test de composant ajouté : aucune logique pure nouvelle. La recette visuelle est faite par Jordan.
