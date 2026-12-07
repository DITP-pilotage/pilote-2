# Répartition géographique et listes territoriales décidées par les mailles applicables (PR 13)

Date : 2026-12-07
Statut : validée par Triko le 2026-12-07
Chantier : suppression du mandat, PR 13 du plan `2026-12-02-suppression-mandat-plan-pr.md`. Rebasée directement sur dev : elle ne dépend d'aucune autre PR de la pile.

## Intention

`chantier_identite.possede_taux_avancement_departemental` et `_regional` sont calculés dans dbt sur le taux **mandat** (`compute_ta_ch.tag_ch`). Tant qu'ils existent, la chaîne de calcul du mandat ne peut pas être supprimée. Ils ne servent pas aux alertes : l'alerte « absence de taux départemental » est déjà calculée dans l'appli, sur le jalon par défaut.

Ils décident, avec `est_territorialise` et `possede_meteo_*`, de deux choses à la maille départementale ou régionale :

- l'affichage de la section « Répartition géographique » : page chantier (`SectionRepartitionGeographique.tsx`) et rapport détaillé (`RapportDétailléChantier.tsx`, avec ses deux cartes) ;
- la présence d'un chantier dans les listes de l'accueil et du rapport détaillé (`appliquerFiltreTerritorialise` des deux use cases `RecupererChantiersAccessiblesEnLecture…V2`).

Décision de Triko : ces choix relèvent de la territorialisation du chantier, pas de la présence d'un taux. On décide par les **mailles applicables**, et les quatre colonnes `possede_*` disparaissent.

## Règle

À la maille M (départementale ou régionale), la section est affichée et le chantier figure dans la liste si et seulement si M fait partie des mailles applicables du chantier (`chantier_identite.mailles_applicables`, `maillesApplicables` dans les contrats).

- dbt calcule `mailles_applicables` ainsi : un chantier territorialisé prend ses mailles déclarées (toutes par défaut), un chantier non territorialisé n'a que `NAT`. La règle contient donc déjà `est_territorialise`.
- La maille nationale ne change pas : pas de filtre, et la section n'y dépend pas de la maille (`mailleSelectionnee` vaut toujours `departementale` ou `regionale`).
- Le reste du filtre des listes ne change pas (ligne du territoire `est_applicable`, profil DROM, filtres de l'utilisateur).
- Les deux cartes du rapport détaillé (avancement et météo) s'affichent dès que la section s'affiche.
- Limite connue : la réplication des valeurs régionales au département (`replicate_val_reg_to = 'DEPT'` dans les métadonnées) rend applicables les lignes départementales (`chantier_territoire.est_applicable`) sans ajouter `DEPT` aux mailles déclarées. Un tel chantier sortirait des listes départementales et perdrait la section à cette maille. Aucun chantier ne l'utilise (base démo du 2026-11-20, métadonnées locales). Si la DITP l'active, `mailles_applicables` devra suivre les mailles calculées dans dbt.

## Approches considérées

| Approche | Pour | Contre | Sort |
|---|---|---|---|
| Booléen sur « n'importe quel jalon » dans dbt | Un seul fichier, aucun effet visible | Garde un critère « présence d'un taux » qui n'a pas lieu d'être | Écartée |
| Booléen par jalon dans `chantier_territoire_jalon` | Suit le jalon | Répète une information de chantier sur chaque territoire | Écartée par Triko |
| Booléen calculé par le serveur sur le jalon par défaut | Comme l'alerte d'écart et la tendance | Les archivés non territorialisés perdent la section à chaque bascule | Écartée au profit de la règle ci-dessous |
| Retirer seulement `possede_taux_*` (territorialisé ou météo) | Aucun effet sur les chantiers actifs | Garde deux critères hétérogènes | Mesurée, non retenue |
| **Mailles applicables** | Une seule règle, déjà celle du filtre « territorialisation » de l'accueil | 9 chantiers actifs perdent la section départementale | **Retenue** |

## Effet visible (base démo, copie de la prod du 2026-11-20)

Aucun chantier ne gagne la section ni une place dans une liste : une maille applicable implique aujourd'hui un chantier territorialisé, qui l'affichait déjà.

Chantiers qui perdent la section (chantiers supprimés exclus) :

| Chantier | Statut | Maille | Territorialisé | Mailles applicables | Raison de l'affichage actuel | Liste |
|---|---|---|---|---|---|---|
| CH-006 Faciliter la vie des entreprises… | Publié | dép. | oui | rég., nat. | territorialisé (+ météo dép. 2024) | déjà absent |
| CH-061 Protéger les espaces naturels… | Publié | dép. | oui | rég., nat. | territorialisé (+ météo dép. 2024) | déjà absent |
| CH-073 Lycée professionnel… | Publié | dép. | oui | rég., nat. | territorialisé (+ météo dép. 2024) | déjà absent |
| CH-078 Logements pour les étudiants | Publié | dép. | oui | rég., nat. | territorialisé (+ météo dép. 2025) | déjà absent |
| CH-082 Plan Culture et Ruralités | Publié | dép. | oui | rég., nat. | territorialisé | déjà absent |
| CH-155 Transformation écologique de l'État | Publié | dép. | oui | rég., nat. | territorialisé (+ météo dép. 2024) | déjà absent |
| CH-173 Souveraineté industrielle | Publié | dép. | oui | rég., nat. | territorialisé (+ météo dép. 2024) | déjà absent |
| CH-007 Souveraineté économique par la commande publique | Brouillon | dép. | oui | rég., nat. | territorialisé | déjà absent |
| CH-018 Génération d'agriculteurs | Brouillon | dép. | oui | rég., nat. | territorialisé (+ météo dép. 2024) | déjà absent |
| CH-001 France 2030 | Archivé | dép. et rég. | non | nat. | météo | **retiré** |
| CH-128 Lutte contre la cybercriminalité | Archivé | dép. et rég. | non | nat. | taux mandat | **retiré** |
| CH-135 Décisions de justice en moins d'un an | Archivé | dép. | non | nat. | taux mandat | **retiré** |
| CH-136 Aide juridictionnelle en moins de 5 jours | Archivé | dép. | non | nat. | taux mandat | **retiré** |
| CH-015, CH-052, CH-057, CH-066, CH-130, CH-141, CH-171 | Archivé | dép. | oui | rég., nat. | territorialisé (± météo dép.) | déjà absent |

- Les 9 chantiers actifs affichaient à la maille départementale une carte de départements où ils ne s'appliquent pas, et souvent d'anciennes météos départementales.
- Les listes ne changent que pour 4 chantiers archivés non territorialisés.

## Ce qui change

- **Appli**
  - Client : la section des deux pages lit `chantier.maillesApplicables.includes(mailleSelectionnee)`. Les props `afficheCarteAvancement` et `afficheCarteMétéo` de `Cartes` disparaissent si elles n'ont pas d'autre utilisateur.
  - Serveur : `appliquerFiltreTerritorialise` lit `mailles_applicables` au lieu des quatre colonnes.
  - Contrats et types : `tauxAvancementDonnéeTerritorialisée` et `météoDonnéeTerritorialisée` sont retirés (`ChantierContrat`, `Chantier.interface.ts`, `ChantierAccueilContratV2`, `ChantierRapportDetailleContratV2`), ainsi que les quatre colonnes de `PrismaChantier` et de `CHANTIER_IDENTITE_SELECT`.
- **Migration Prisma** : `ALTER TABLE public.chantier_identite DROP COLUMN` des quatre colonnes. Aucune vue n'en dépend sur la base démo.
- **Seed e2e** : les quatre colonnes sont retirées par nom de `tests/seed/public/chantier_identite.csv` (chargé par `\COPY` positionnel).
- **Fixtures** : celles de `fiche-territoriale/__tests__/…/PrismaChantierRepository.integration.test.ts` et de `Chantier.unit.test.ts`.
- **Tests** : un cas d'intégration par use case de liste : un chantier territorialisé aux seules mailles régionale et nationale n'apparaît pas dans la liste départementale ; un chantier non territorialisé n'apparaît dans aucune liste départementale ou régionale.

## Ce qui ne change pas

- **dbt**, dans cette PR. `chantier_identite.sql` produit encore les quatre colonnes. Une fois la migration passée, le `MERGE` les ignore, comme entre les PR 11 et 12.
- L'alerte « absence de taux départemental », les exports, Albert et l'API publique ne lisent pas ces colonnes.

## Déploiement

- Pas d'ordre imposé avec dbt : une colonne que dbt produit encore et que la table n'a plus est ignorée.
- Pendant le déploiement de l'appli, les anciens conteneurs lisent les colonnes supprimées : quelques minutes d'erreurs possibles, comme pour les migrations précédentes de la pile.
- La PR de nettoyage dbt (ci-dessous) ne doit partir qu'**après** cette migration, dans chaque environnement. Avant, le run horaire casserait.

## copilot

Lu sur `origin/main` (23229c0) : `stg__pilote_chantier` importe les quatre colonnes avec `COALESCE(…, FALSE)`, et aucun modèle ne les lit ensuite. Après la migration, elles arriveront vides, donc `FALSE`. L'équipe copilot peut les retirer de `stg__pilote_chantier`, `_pilote__sources.yml` et `cp_staging/pilote/schema.yml`.

## PR de nettoyage dbt (suivante)

- Dans `chantier_identite.sql` : retirer les CTE `ch_maille_has_ta_pivot_clean` et `ch_has_meteo` (et `synthese_triee_par_date`), les quatre colonnes et leurs jointures. Mettre à jour `models/exposition/chantier/schema.yml`.
- Plus aucun modèle d'exposition ne lira alors `compute_ta_ch` : toute la chaîne du mandat devient retirable (liste dans la description de #2871, à vérifier avec `dbt ls`). copilot lit encore `compute_ta_indic.tag`, `merge_computed_values.vacg` et `vcg` : à coordonner.

## Laissé au plan

- L'emplacement de la règle commune aux deux use cases (fonction de domaine ou copie locale).
- Le sort de CH-108 dans le seed e2e (non territorialisé, mais déclaré applicable partout) : il pourrait apparaître dans les listes départementales des e2e. À traiter seulement si un test le révèle.
