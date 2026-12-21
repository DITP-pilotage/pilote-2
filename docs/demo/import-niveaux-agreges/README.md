# Démo : import sur les niveaux agrégés d'un axe (PIL-2155)

Deux indicateurs du seed, vides au départ, sur l'axe « Âge en sortie de formation » :

| Indicateur | Fonction de l'axe | Ce que l'import accepte                                         |
| ---------- | ----------------- | --------------------------------------------------------------- |
| IND-107    | aucune (`NONE`)   | les tranches, les classes d'âge (Jeunes, Adultes) et « Tous »   |
| IND-108    | moyenne (`AVG`)   | les tranches seulement : classes d'âge et ensemble se calculent |

L'axe : Jeunes (16-17 ans, 18-25 ans), Adultes (26-44 ans, 45-64 ans).

## Les fichiers

| Fichier                  | Ce qu'il montre                                                                                                                                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `1-format-standard.csv`  | Le format standard, lu sans l'assistant. Chaque tranche, chaque classe d'âge et « Tous », pour quatre départements.                                                                                  |
| `2-export-tableur.csv`   | Un export de tableur, lu par l'assistant : départements par leur nom, trimestres en colonnes, « Total » pour l'ensemble, un libellé approché (« 18 à 25 ans ») et une cellule d'âge vide pour Paris. |
| `3-sans-colonne-age.csv` | Le format standard sans la colonne d'âge : toutes les valeurs portent sur « Tous ».                                                                                                                  |

## Scénario

1. **IND-107, `1-format-standard.csv`.** Toutes les lignes sont prêtes. « Jeunes » et « Adultes » sont reconnus comme classes d'âge, « Tous » comme l'ensemble. Importer, puis afficher « Jeunes » dans le filtre d'âge : c'est la valeur du fichier, pas un calcul.
2. **IND-107, `2-export-tableur.csv`.** L'assistant lit le tableau. « Total » devient « Tous ». La cellule vide de Paris est à corriger : la sélectionner, puis « Choisir une modalité ». La liste montre « Tous », puis chaque classe d'âge et ses tranches en retrait. Une cellule vide n'est jamais lue comme « Tous » : c'est l'utilisateur qui choisit.
3. **IND-107, `3-sans-colonne-age.csv`.** Le fichier n'a pas de colonne d'âge : ses valeurs portent sur « Tous ».
4. **IND-108, `1-format-standard.csv`.** Seules les tranches sont prêtes. « Jeunes », « Adultes » et « Tous » sont à corriger : l'axe les calcule, une valeur saisie à ces niveaux ne serait pas lue. Le fichier 3 n'est pas au format standard de cet indicateur (la colonne d'âge y est obligatoire) : l'assistant le lit, puis le refuse, faute de colonne d'âge.

Les dates sont en 2025, avant les objectifs du seed (décembre 2025) : la fiche montre aussi un taux de progression.

Relancer le seed ne vide pas les deux indicateurs : pour rejouer la démo, supprimer leurs valeurs à la main.

Le fichier 2, et le fichier 3 sur IND-108, passent par l'assistant IA : il faut une clé `ALBERT_API_KEY` valide dans `apps/kpilote-api/.env`.
