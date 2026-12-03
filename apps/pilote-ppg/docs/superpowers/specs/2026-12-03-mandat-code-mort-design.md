# PR 8 : retrait du code mort qui lit le mandat

Date : 2026-12-03
Plan d'ensemble : `docs/superpowers/plans/2026-12-02-suppression-mandat-plan-pr.md` (non versionné), section « PR 8 ».
Base : PR 7 (#2858, branche `claude/albert-rapport-pva-dernier-jalon-e535f9`, commit ec1775e41).

## Intention

Les PR 1 à 7 ont retiré toutes les lectures **visibles** du mandat. Il reste des lectures qui chargent les colonnes mandat sans rien en afficher. La PR 11 supprimera ces colonnes. Cette PR retire donc ces dernières lectures pour qu'après elle, l'app ne lise ni n'écrive plus rien de ces colonnes.

## Objectifs

- Plus aucune lecture ni écriture de ces colonnes dans le code de l'app (hors tests) :
  - `chantier_territoire` : `taux_avancement_mandat`, `date_taux_avancement_mandat`, `ecart` (`chantier_territoire_jalon.ecart` reste) ;
  - `indicateur_territoire` : `taux_avancement_mandat`, `taux_avancement_mandat_proposition`, `valeur_cible_mandat`, `date_valeur_cible_mandat`, `valeur_actuelle_mandat`, `date_valeur_actuelle_mandat` ;
  - la clé JSON `taux_avancement_mandat` de `historique_valeurs`.
- Le code mort qui portait ces valeurs part aussi, ainsi que ses types.
- Après la PR, un `git grep` de ces colonnes ne trouve plus que :
  - `schema.prisma` et les migrations ;
  - le seed e2e et les seeds d'evals (PR 11) ;
  - les fixtures de tests ;
  - les docs `docs/superpowers`.

## Non-objectifs

- `schema.prisma`, la migration, le seed e2e et les seeds d'evals : PR 11.
- `tendance`, `tendance_int_index` et `*_valeur_precedente` de `chantier_territoire` : PR 14. `avancementPrecedent` du rapport détaillé reste affiché.
- `est_barometre` et `raw_data.metadata_engagement`, qui n'ont rien à voir avec le mandat.
- **Fixtures de tests** qui écrivent dans les colonnes mandat : gardées jusqu'à la PR 11 (décision du 2026-12-03). Elles continuent de prouver que ces colonnes sont ignorées. Seuls les tests qui vérifient un champ supprimé changent.
- Pas de restructuration au-delà du retrait. Par exemple, `Avancement` reste un objet `{ annuel }`.

## Anti-objectifs

Aucun changement visible : écrans, impression, exports, API publiques, Albert, mails.

## Approches (découpage)

| Approche | Décision |
|---|---|
| **Une PR en trois commits** | **Retenue.** Chaque commit se relit seul, et la pile ne gagne qu'un étage. |
| Deux PR, serveur puis client | Écartée. Les types modifiés (`Avancement`, `DétailsIndicateur`, `TerritoireDonnées`) sont partagés, donc chaque PR serait bancale seule. |
| Deux PR, chantier puis indicateur | Écartée. `Avancement` sert aux deux : il faudrait le dédoubler puis le réunifier, et la pile gagnerait un étage de plus. |

Commits, dans l'ordre :

1. Suppression de la cartographie inatteignable des indicateurs.
2. `avancement.global` côté chantier et côté indicateur, avec le type `Avancement`.
3. Le reste côté indicateur : `valeurCible` / `dateValeurCible` mandat, `proposition.tauxAvancement`, les champs chargés jamais lus, et l'écriture.

Chaque commit passe le lint seul.

## Décisions

### 1. Cartographie inatteignable (commit 1)

`IndicateurDétails` n'est rendu que sous `PageChantier`, avec `IndicateurDetailsModeProvider mode="widget"`. La branche qui affiche `CartographieAvecSelecteurIndicateur` exige un chantier territorialisé hors mode widget : elle n'est jamais atteinte.

- Supprimer le dossier `src/client/components/_commons/Cartographie/CartographieAvecSelecteurIndicateur/` (4 fichiers).
- Dans la branche `else` de `IndicateurDétails`, retirer le bloc des deux cartes et de leur comparaison, ainsi que les deux `useQueryState` (`carteIndG`, défaut `"avancementMandat"`, et `carteIndD`).
- **Garder** l'`IndicateurEvolution` de cette branche : il est atteint pour un chantier non territorialisé.
- Retirer toute la chaîne `carteIndG` / `carteIndD` :
  - `cartographieIndicateurTypes` et les deux paramètres de `chantierDetailSearchParams.ts` ;
  - les props `cartographieGaucheIndicateur` / `cartographieDroiteIndicateur` de la page `chantier/[id]/[territoireCode].tsx`, du contexte serveur de la page chantier, de `IndicateurBloc` et de `IndicateurDétails` ;
  - le type `CartographieIndicateurType`.
- Une ancienne URL qui porte encore `?carteIndG=…` continue de fonctionner : le paramètre est simplement ignoré.

### 2. `avancement.global` (commit 2)

- `Avancement` devient `{ annuel: number | null }`.
- `DonneesComparaisonDuTauxDAvancementType.ppgTauxDAvancementValeurPrecedente` est typé `number | null` au lieu de `Avancement["global"]`. La valeur reste affichée.
- **Page chantier** (`ChantierContrat.ts`, `TerritoireDonnées`) : retirer `avancement.global`, `avancementPrécédent`, `dateDeMàjDonnéesQuantitatives` (date mandat) et `dateTauxAvancementPrecedent`, aux mailles nationale, régionale et départementale. Aucun n'est lu côté client.
- **Accueil** (`ChantierAccueilContratV2.ts`) : retirer `avancement.global`.
- **Rapport détaillé** :
  - `ChantierRapportDetailleContratV2.ts` : retirer `avancement.global` de chaque territoire.
  - Agrégateur client (`agrégateurRapportDetaille`) : retirer `global` des données brutes et des répartitions, par territoire comme par maille.
  - `rapport-detaille.tsx` : ne plus construire que `annuel`, sans les cas `"global"` des deux fonctions d'aide.
  - Props `AvancementChantierRapportDetaille` (type) et `AvancementChantier` (composant) : `nationale.global` est renommé `nationale.statistiques` et ne garde que `médiane`, `minimum` et `maximum` (statistiques du jalon, affichées). `moyenne` et `date` partent, ainsi que `departementale.global` et `regionale.global`.
- **Agrégateur serveur** (`agregateurListeChantiers`) : retirer les statistiques `global` (moyenne, médiane, min, max) par territoire et par maille. Seul `annuel.moyenne` reste ; c'est le seul qui soit lu. `ChantierSQLRepository` ne charge plus `taux_avancement_mandat`.
- **Indicateur** : retirer `avancement.global` de `DétailsIndicateur` (partagé) et de `DetailsIndicateur` (serveur), dans `PrismaIndicateurRepository` (deux convertisseurs) et dans `IndicateurSQLRepository`.
- Supprimer `src/client/components/PageChantier/AvancementChantier.ts` (`AvancementChantierContrat`, jamais importé).
- `PrismaChantier.ts` et `chantierTerritoireSelect` (`PrismaChantierRepository`) : retirer `taux_avancement_mandat`, `date_taux_avancement_mandat` et `ecart`. Ce dernier est chargé mais jamais lu : seul l'écart du jalon sert.

### 3. Le reste côté indicateur (commit 3)

- `DétailsIndicateur`, `DetailsIndicateur` et `DetailsIndicateursTerritoireContrat` : retirer `valeurCible`, `dateValeurCible` (mandat), `proposition.tauxAvancement` et la clé `taux_avancement_mandat` de `HistoriqueValeur`. `valeurCibleAnnuelle` et `listeValeursCiblesAnnuelles` restent.
- `PrismaIndicateurRepository` :
  - `recupererPourExports` : retirer du select les colonnes mandat d'`indicateur_territoire`, ainsi que `taux_avancement_mandat` et `ecart` de `chantier_territoire` ;
  - `récupérerHistoriquePourExports` : retirer du select `valeur_cible_mandat` / `date_valeur_cible_mandat`, et du mapping `valeurCible` / `dateValeurCible` ;
  - les deux convertisseurs : retirer `valeurCible` et `dateValeurCible` ;
  - `recupererPropositionValeurAvancement` : retirer `tauxAvancement`.
- `HistoriqueIndicateurPourExport` : retirer `valeurCible` et `dateValeurCible`, jamais lus par l'export.
- `IndicateurSQLRepository` : retirer `valeurCible` et `dateValeurCible`, et la clé `taux_avancement_mandat` de `historique_valeurs`.
- **Écriture** : `supprimerTauxAvancementProposition` (`indicateur-territoire-valeur-evenement`) ne remet plus `taux_avancement_mandat_proposition` à null. Seule la mise à jour des jalons reste. Le test correspondant perd son assertion sur la colonne mandat ; sa fixture reste.
- Commentaire faux de `BaseLignesPropositionValeurAvancement.tsx:101` : la date affichée est celle de la proposition, pas celle du mandat.
- `prd/LLM_SYNTHESE_RESULTATS.md:258` : retirer la ligne qui décrit `global`.

## Vérification

- `git grep` des colonnes : uniquement les emplacements listés dans les objectifs.
- `pnpm exec dotenv run -f .env.test -- pnpm lint` dans `apps/pilote-ppg`.
- `pnpm test:server` et `pnpm test:client`.
- E2e : seulement après accord de l'utilisateur.
- Relecture du diff.

## Laissé au développeur

- Les tests à adapter, que `tsc` signalera. Si un test unitaire de l'agrégateur ne vérifiait que des statistiques `global`, il est supprimé. S'il vérifiait aussi `annuel.moyenne`, il est réduit à cette partie.
- La forme des fonctions d'aide de `rapport-detaille.tsx` une fois le paramètre `"global" | "annuel"` devenu inutile.

## Relevé hors périmètre (pour la PR 11)

`prisma migrate deploy` tourne pendant `pnpm build`, alors que les anciens conteneurs servent encore. Leur client Prisma lit toutes les colonnes scalaires dès qu'une requête n'a pas de `select` (par exemple le `include` de `IndicateurSQLRepository` sur `indicateur_territoire`). Un `DROP COLUMN` dans le même déploiement provoquera donc des erreurs « column does not exist » le temps de la bascule.

Parade possible, en deux déploiements :
1. `schema.prisma` sans les colonnes, sans migration ;
2. la migration `DROP`.
