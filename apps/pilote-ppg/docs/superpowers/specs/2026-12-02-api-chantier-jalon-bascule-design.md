# API publique chantier sur le jalon de bascule (PR 4)

Date : 2026-12-02
Statut : à valider
Plan d'ensemble : PR 4 de `2026-12-02-suppression-mandat-plan-pr.md` (suppression du mandat).

## Pourquoi

Les taux « fin de mandat » sont dépréciés au profit des jalons annuels. La route `GET /api/open-api/chantier/{id}/donnees` lit encore `chantier_territoire.taux_avancement_mandat`. Elle renvoie aussi un `taux_avancement_annuel` figé sur le jalon 2025, codé en dur, où un taux de 0 devient « Non applicable ». Il faut la faire passer sur le jalon de bascule avant de supprimer les colonnes mandat (PR 11).

## Objectifs

- `taux_avancement_dept`, `taux_avancement_region` et `taux_avancement_nat` lisent `chantier_territoire_jalon` pour l'année de bascule : celui du territoire, celui de sa région parente et le national.
- `taux_avancement_annuel` est gardé mais déprécié, sur le modèle de `valeur_actuelle` dans la route indicateur : il reprend le taux du territoire de la ligne, c'est-à-dire `taux_avancement_dept`, `taux_avancement_region` ou `taux_avancement_nat` selon la maille. Révision du 2026-12-07 : la première version le supprimait.
- Un champ `jalon` (l'année, un nombre) est ajouté à la racine de la réponse.
- Les trois taux deviennent des nombres ou `null`, et non plus des chaînes au format français (`"45,3"`, `"Non applicable"`). Décision de l'utilisateur : le contrat casse de toute façon, et c'est ce qu'annoncent la doc et la route indicateur.

## Hors périmètre

- Colonnes mandat en base, dbt : autres PR.
- Route indicateur et schémas `DonneeIndicateurContrat` et `DonneeTerritoireIndicateurContrat` : PR 5, en parallèle.
- `info.version` de la doc.
- Autres écarts entre la doc et la réponse (`zone_id` absent de la réponse, `publication` décrit comme un tableau, `meteo` qui peut être `null`, `responsables_locaux` à « Non applicable ») : inchangés.

## Contraintes

- Réutiliser `getAnneeDateDeBascule(new Date(), configuration().dateBasculeAffichageValeursAnneePrecedente)` tel quel, sans helper partagé avec la route indicateur.
- Le champ `jalon` a le même nom et le même type que dans la PR 5 : `jalon: number` en TypeScript, `type: integer` et `example: 2026` dans la doc.
- Rupture du contrat public : prévenir les détenteurs de jetons Open API avant la mise en production.

## Approches

| Approche | Retenue | Raison |
|---|---|---|
| La route calcule l'année et la passe à la query, puis au repository | oui | Même schéma que la route indicateur (`ListerIndicateursHandler`). La query et le repository restent testables avec une année donnée. |
| La query calcule l'année elle-même | non | Dépend de la date du jour, plus dur à tester, diverge de la route indicateur. |
| Requête séparée pour les taux | non | Une requête de plus, sans gain : l'include Prisma charge déjà les jalons. |

## Conception

- **Route** (`src/pages/api/open-api/chantier/[chantierId]/donnees.ts`) : calcule le jalon de bascule et le passe à `RecupererDonneesChantierQuery.handle(chantierId, territoires, jalon)`.
- **Query** : transmet le jalon à `récupérerDonneesChantier` et le passe au présentateur, qui l'écrit à la racine du contrat.
- **Repository** (`PrismaChantierRepository.récupérerDonneesChantier(chantierId, territoireCodes, jalon)`) :
  - l'include filtre `chantier_territoire_jalon` sur `jalon` ;
  - les trois taux suivent la logique de `recupererPourExports` : le taux du jalon pour le territoire (DEPT), pour la région parente (REG et DEPT), et pour `NAT-FR` ;
  - un taux de 0 reste 0 (`verifyValeurIsNotNullOrUndefined`, sans `|| null`) ;
  - si la région parente ou `NAT-FR` n'est pas applicable pour le chantier, le taux vaut `null` au lieu de faire planter la route (aujourd'hui `find(...)!`, puis une erreur 500).
- **Domaine** (`DonneeChantier`) : retrait de `tauxDAvancementAnnuel`. Le champ déprécié n'existe que dans le contrat.
- **Contrat** (`DonneeChantierContrat.ts`) : `jalon: number` à la racine ; les trois taux en `number | null`, sans formatage ; `taux_avancement_annuel` en `number | null`, choisi par le présentateur selon la maille (DEPT, REG ou NAT).
- **Doc** (`doc/api/pilote-api.yml`) :
  - `DonneeChantierContrat` : ajout de `jalon` (`type: integer`, `example: 2026`, description « Année du jalon dont sont tirés les taux d'avancement ») ;
  - `DonneeTerritoireChantierContrat` : les trois taux en `type: [number, 'null']`, avec une description qui cite le jalon ; `taux_avancement_annuel` en `type: [number, 'null']`, `deprecated: true` et « Ce champ est déprécié. Utilisez plutôt le champ 'taux_avancement_dept', 'taux_avancement_region' ou 'taux_avancement_nat', selon la maille. »

## Tests

- **Intégration** (`src/server/chantiers/__tests__/infrastructure/adapters/PrismaChantierRepository.integration.test.ts`, nouveau `describe("#récupérerDonneesChantier")`, aucun test aujourd'hui) :
  - maille DEPT : taux du département, de sa région et du national tirés du jalon demandé, en ignorant un autre jalon et le taux mandat ; un taux à 0 parmi eux reste 0 ;
  - maille REG : taux départemental `null`, taux régional et national du jalon ;
  - aucun jalon pour l'année demandée : taux `null` ;
  - région parente non applicable : taux régional `null`, sans erreur.
- **e2e** (`tests/open-api/export-donnee-chantier.spec.ts`) : `jalon` égal à l'année calculée dans le test avec `getAnneeDateDeBascule`, comme les e2e d'export CSV ; taux à `null`, `taux_avancement_annuel` compris. Le seed n'a aucun taux pour CH-129, donc le test ne dépend pas de la date d'exécution. Les valeurs sont couvertes par les tests d'intégration.
- **Unitaire** (`src/server/chantiers/__tests__/app/contrats/DonneeChantierContrat.unit.test.ts`) : en maille DEPT, REG et NAT, `taux_avancement_annuel` reprend le taux de la maille.

## Laissé à l'implémentation

- Formulation exacte des descriptions de la doc.
- Ordre des clés dans le contrat (`jalon` en tête).
