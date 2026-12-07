# API publique indicateur sur le jalon de bascule

Date : 2026-12-02
Statut : validé par Triko le 2026-12-02.
Contexte : PR 5 du plan « suppression du mandat » (`docs/superpowers/plans/2026-12-02-suppression-mandat-plan-pr.md`, non commité).

## Intention

La route `GET /api/open-api/chantier/{chantierId}/indicateur/{indicateurId}/donnees` lit encore les colonnes « fin de mandat » d'`indicateur_territoire`, dépréciées au profit des jalons annuels. Elle doit lire le jalon de bascule, comme le fait déjà `valeur_avancement`. La rupture du contrat public est assumée : les détenteurs de jetons Open API seront prévenus avant la mise en production.

## Objectifs

- `taux_avancement`, `valeur_cible` et `date_valeur_cible` lisent le jalon de bascule.
- `valeur_actuelle`, `date_valeur_actuelle`, `valeur_cible_annuelle`, `date_valeur_cible_annuelle` et `taux_avancement_annuel` sont gardés mais dépréciés, sur le modèle de `valeur_actuelle` (PIL-595) : chacun reprend la valeur de son remplaçant (`valeur_avancement`, `date_valeur_avancement`, `valeur_cible`, `date_valeur_cible`, `taux_avancement`). Leurs valeurs ne changent donc pas pour un client. Révision du 2026-12-07 : la première version les supprimait.
- Ajout de `jalon` (un nombre, l'année) à la racine de la réponse. La PR 4 (API chantier) ajoute le même champ, avec le même nom et le même type.

## Hors périmètre

- Les colonnes mandat en base et dbt (PR 11 et 12).
- Le schéma `DonneeChantierContrat` et la version de la doc (PR 4).
- Un helper de bascule partagé avec la route chantier.
- Prolonger le seed e2e au-delà de 2026.
- Deux défauts relevés sur la route, déjà présents :
  - elle ne vérifie pas que l'indicateur appartient au chantier de l'URL : avec un accès au chantier A, on lit les données de n'importe quel indicateur ;
  - un indicateur inconnu fait une 500 (`listeDonneesIndicateurs[0]` indéfini dans le presenter).

## Approches

| Approche                                             | Pour                                                                      | Contre                                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Le handler passe le jalon au presenter** (retenue) | Le handler calcule déjà le jalon ; ni le use case ni le port ne changent. | Le presenter prend un argument de plus.                                        |
| Le use case renvoie `{ jalon, donnees }`             | Le jalon voyage avec les données.                                         | Le use case ne fait que relayer un paramètre qu'il reçoit déjà.                |
| `DonneeIndicateur` porte le jalon                    | Tout est dans le domaine.                                                 | Le jalon est répété sur chaque territoire alors qu'il est commun à la réponse. |

## Conception

- **Domaine** : `DonneeIndicateur` remplace les six champs `*Annuel*` et `*Globale` par `valeurCible`, `dateValeurCible` et `tauxAvancement`, lus sur le jalon chargé par `listerParIndicId`. `DonneeIndicateurBuilder` suit.
- **Repository** : seul `convertirEnDonneeIndicateur` change. La requête charge déjà le jalon demandé.
- **Handler** : `presenterEnDonneeIndicateurContrat(chantierId, jalon, listeDonneesIndicateurs)`.
- **Contrat TS** : `jalon: number` à la racine de `DonneeIndicateurContrat`, les cinq champs dépréciés restent dans `DonneeTerritoireContrat` (`// TODO: supprimer cette colonne`), et le presenter les remplit avec les valeurs de leurs remplaçants.
- **Doc `doc/api/pilote-api.yml`** :
  - `DonneeIndicateurContrat` : ajout de `jalon` (`type: integer`, exemple `2026`) ;
  - `DonneeTerritoireIndicateurContrat` : descriptions qui disent que les valeurs viennent du jalon ; les cinq champs dépréciés ont le type nullable de leur remplaçant, `deprecated: true` et « Ce champ est déprécié. Utilisez plutôt le champ '…' » ;
  - correction de `valeur_initiale` (documentée comme une date, c'est un nombre) et ajout de `date_valeur_initiale` (renvoyée, non documentée).

## Tests

- `ListerDonneesIndicateurParIndicIdUseCase.unit.test.ts` : nouveaux champs, et vérification que le jalon est transmis au repository.
- `PrismaIndicateurRepository.integration.test.ts`, `#listerParIndicId` : des valeurs mandat différentes de celles du jalon, pour prouver qu'on lit le jalon.
- e2e `tests/open-api/export-donnee-indic-quanti.spec.ts` : les cinq champs dépréciés égaux à leurs remplaçants, `jalon` attendu calculé avec `getAnneeDateDeBascule`, comme les e2e d'export CSV.

## Limite connue

Le seed e2e contient des jalons de 2022 à 2026, et la bascule e2e tombe le 31 mars. À partir du 31 mars 2027, le jalon de bascule sera 2027, absent du seed : cet e2e cassera, comme ceux des exports CSV et la `valeur_avancement` de cette même route aujourd'hui.
