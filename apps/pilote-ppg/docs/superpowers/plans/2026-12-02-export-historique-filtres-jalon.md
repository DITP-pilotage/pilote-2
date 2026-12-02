# Export historique : filtres « chantiers signalés » sur le jalon, plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** les alertes « en écart », « taux non calculé » et « absence de taux départemental » de l'export historique des indicateurs lisent le jalon par défaut, plus le mandat.

**Architecture :** le handler calcule le jalon par défaut et le transmet au use case, qui le passe à `PrismaIndicateurRepository.récupérerHistoriquePourExports`. La requête charge `chantier_territoire_jalon` de ce jalon et en tire l'écart, le taux et la présence d'un taux départemental, comme `recupererPourExports`.

**Tech Stack :** Next.js (routes API), Prisma, Vitest (projet `server-integration`, tests joués dans une transaction annulée).

**Spec :** `docs/superpowers/specs/2026-12-02-export-historique-filtres-jalon-design.md`

## Global Constraints

- Tous les chemins sont relatifs à `apps/pilote-ppg`.
- Jalon par défaut : `getAnneeDateDeBascule(new Date(), configuration().dateBasculeAffichageValeursAnneePrecedente)`, importé de `@/components/_commons/IndicateursChantier/Bloc/ValeurEtDate/getAnneeDateDeBascule`.
- Ne pas toucher à `valeurCible` / `dateValeurCible` ni à leur select `valeur_cible_mandat` / `date_valeur_cible_mandat` (PR 8), ni à `tendance` (PR 14).
- Commentaires et noms de tests en français ; nommage métier en français, technique en anglais.
- Assertions : `expect(result).toEqual([...])`.
- **Ne pas commiter** sans demande explicite de l'utilisateur.
- La base de test contient des chantiers persistés `CH-001` à `CH-020` : laisser `fixtures.chantierIdentite` générer les identifiants.

## Review Focus

- Chantier sans ligne `chantier_territoire_jalon` pour le jalon par défaut (563 couples en prod ont un taux mandat sans taux 2026) : écart null, donc pas d'alerte « écart » ; taux null, donc alerte « taux non calculé » si la cible est attendue. Couvert par le test « taux non calculé », où le chantier en alerte n'a aucune ligne pour le jalon par défaut.
- Chantier sans territoire départemental applicable : `chantierAUnTauxAvancementDepartemental` reste `true`, donc aucune alerte. Logique inchangée, pas de test dédié.
- `cible_attendue = false` : aucune alerte « taux non calculé » ni « absence de taux départemental ». La logique est portée par `Alerte`, inchangée.
- Plusieurs alertes cochées à la fois : elles se combinent en OU dans `verifierOptionChantiersSignales`, inchangé.
- Jalon sélectionné égal au jalon par défaut (cas courant) : les deux selects portent sur la même année, sans effet de bord.

---

### Task 1 : filtres de l'export historique sur le jalon par défaut

**Files :**
- Test (création) : `src/server/chantiers/__tests__/usecases/ExportCsvDesHistoriquesIndicateursUseCase.integration.test.ts`
- Modify : `src/server/chantiers/infrastructure/handlers/ExportCSVHistoriqueIndicateurHandler.ts` (calcul du jalon par défaut, appel de `run`)
- Modify : `src/server/chantiers/usecases/ExportCsvDesHistoriquesIndicateursUseCase.ts` (`run`, appel au repository, appel à `verifierOptionChantiersSignales`)
- Modify : `src/server/chantiers/domain/ports/IndicateurRepository.ts` (signature de `récupérerHistoriquePourExports`)
- Modify : `src/server/chantiers/infrastructure/adapters/PrismaIndicateurRepository.ts` (`récupérerHistoriquePourExports` : selects et mapping)
- Modify : `src/server/chantiers/domain/HistoriqueIndicateurPourExport.ts` (renommage du champ)

**Interfaces :**
- `IndicateurRepository.récupérerHistoriquePourExports(chantierIdsLecture: string, territoireCodesLecture: string[], jalon: number, jalonParDefaut: number): Promise<HistoriqueIndicateurPourExport[]>`
- `ExportCsvDesHistoriquesIndicateursUseCase.run({ chantierIds, territoireCodes, profil, indicateurChunkSize, optionsExport, jalon, jalonParDefaut }: { …; jalonParDefaut: number })`
- `HistoriqueIndicateurPourExport.chantierAvancementGlobal` devient `chantierAvancementJalonParDefaut: number | null`.

- [ ] **Step 1 : écrire le test d'intégration (en échec)**

Le use case est instancié avec un vrai repository :

```ts
new ExportCsvDesHistoriquesIndicateursUseCase({
  indicateurRepository: new PrismaIndicateurRepository({ prisma: new PrismaPilote() }),
})
```

Constantes : `jalonSelectionne = 2026`, `jalonParDefaut = 2025`.

Helpers locaux au fichier :

- `creerChantierAvecIndicateurNational(chantierTerritoire: Partial<Prisma.chantier_territoireUncheckedCreateInput> = {})` crée :
  - un `chantierIdentite` avec `ministeres: ["MINEDU"]` ;
  - un `chantierTerritoire` NAT-FR (`code_insee: "FR"`, `maille: "NAT"`, `zone_id: "FRANCE"`, `est_applicable: true`, `...chantierTerritoire`) ;
  - un `indicateurIdentite` avec `mailles_applicables: ["NAT"]` ;
  - un `indicateurTerritoire` NAT-FR avec `evolution_avancement: [{ date: new Date("2025-06-01"), valeur: 10 }]`.

  Il renvoie le chantier.
- `exporterChantierIds(optionsExport: Partial<OptionsExport>, chantierIds: string[]): Promise<string[]>` appelle `run` avec :
  - `territoireCodes: ["NAT-FR"]`, `profil: ProfilEnum.DITP_ADMIN`, `indicateurChunkSize: 10` ;
  - `jalon: jalonSelectionne`, `jalonParDefaut` ;
  - des options toutes vides ou `false`, surchargées par `optionsExport`.

  Il concatène les lots produits par le générateur et renvoie `lignes.map((ligne) => ligne[5])` (colonne « Chantier Id »).

Trois tests, chacun avec deux chantiers. Le premier est en alerte sur le jalon par défaut seulement. Le second est en alerte sur le mandat et sur le jalon sélectionné seulement :

1. `"« en écart » ne garde que les chantiers en écart sur le jalon par défaut"`
   - Chantier en alerte : `ecart: 0` (mandat) ; jalon 2025 `ecart: -15` ; jalon 2026 `ecart: 0`.
   - Chantier hors alerte : `ecart: -15` (mandat) ; jalon 2025 `ecart: 0` ; jalon 2026 `ecart: -15`.
   - Options : `{ estEnAlerteÉcart: true }`.
2. `"« taux non calculé » ne garde que les chantiers sans taux sur le jalon par défaut"`
   - Chantier en alerte : `taux_avancement_mandat: 50` ; **aucune** ligne de jalon 2025 ; jalon 2026 `taux_avancement: 50`.
   - Chantier hors alerte : `taux_avancement_mandat: null` ; jalon 2025 `taux_avancement: 40` ; jalon 2026 `taux_avancement: null`.
   - Options : `{ estEnAlerteTauxAvancementNonCalculé: true }`.
3. `"« absence de taux départemental » ne garde que les chantiers sans taux départemental sur le jalon par défaut"`
   - Chaque chantier a en plus un `chantierTerritoire` DEPT-01 (`maille: "DEPT"`, `code_insee: "01"`, `zone_id: "D01"`, `est_applicable: true`). Les jalons ci-dessous portent sur DEPT-01.
   - Chantier en alerte : DEPT-01 `taux_avancement_mandat: 50` ; jalon 2025 `taux_avancement: null` ; jalon 2026 `taux_avancement: 50`.
   - Chantier hors alerte : DEPT-01 `taux_avancement_mandat: null` ; jalon 2025 `taux_avancement: 40` ; jalon 2026 `taux_avancement: null`.
   - Options : `{ estEnAlerteAbscenceTauxAvancementDepartemental: true }`.

Les lignes de jalon se créent avec `fixtures.chantierTerritoireJalon` et la même maille, le même `code_insee` et le même `zone_id` que le `chantierTerritoire` concerné. Chaque test se termine par :

```ts
expect(await exporterChantierIds(options, [chantierEnAlerte.id, chantierHorsAlerte.id]))
  .toEqual([chantierEnAlerte.id]);
```

- [ ] **Step 2 : lancer le test et vérifier qu'il échoue**

Run : `pnpm exec vitest run --project server-integration src/server/chantiers/__tests__/usecases/ExportCsvDesHistoriquesIndicateursUseCase.integration.test.ts`

Expected : les trois tests échouent. Le filtre lit le mandat, donc il renvoie `[chantierHorsAlerte.id]` au lieu de `[chantierEnAlerte.id]`.

- [ ] **Step 3 : passer le jalon par défaut du handler au repository**

- Handler : calculer `jalonParDefaut` (voir Global Constraints) et le passer à `run`.
- Use case :
  - ajouter `jalonParDefaut: number` aux paramètres de `run` ;
  - appeler `récupérerHistoriquePourExports(id, territoireCodes, jalon, jalonParDefaut)` ;
  - passer `chantierAvancementJalonParDefaut` en 4ᵉ argument de `verifierOptionChantiersSignales`.
- Port : nouvelle signature (voir Interfaces).
- `HistoriqueIndicateurPourExport` : renommer le champ.

- [ ] **Step 4 : lire le jalon par défaut dans `récupérerHistoriquePourExports`**

- Select `chantier_identite.chantier_territoire` :
  - retirer `taux_avancement_mandat` ;
  - ajouter `chantier_territoire_jalon: { where: { jalon: jalonParDefaut }, select: { taux_avancement: true } }`.
- Select `indicateur_territoire.chantier_territoire` :
  - retirer `ecart` et `taux_avancement_mandat` ;
  - ajouter `chantier_territoire_jalon: { where: { jalon: jalonParDefaut }, select: { taux_avancement: true, ecart: true } }`.
- Mapping, avec `chantierTerritoireJalonParDefaut = indicateurPourExport.chantier_territoire.chantier_territoire_jalon.at(0)` :
  - `chantierEcart: verifyValeurIsNotNullOrUndefined(chantierTerritoireJalonParDefaut?.ecart)` ;
  - `chantierAvancementJalonParDefaut: verifyValeurIsNotNullOrUndefined(chantierTerritoireJalonParDefaut?.taux_avancement)` ;
  - `chantierAUnTauxAvancementDepartemental` : liste départementale vide, ou au moins un territoire dont `chantier_territoire_jalon.some((chantierJalon) => chantierJalon.taux_avancement !== null)`.

- [ ] **Step 5 : lancer le test et vérifier qu'il passe**

Run : la commande du Step 2. Expected : 3 tests PASS.

- [ ] **Step 6 : vérifier qu'aucune colonne mandat n'est plus lue pour les filtres**

Run : `grep -n "ecart\|taux_avancement_mandat" src/server/chantiers/infrastructure/adapters/PrismaIndicateurRepository.ts`

Expected : aucune occurrence entre la signature de `récupérerHistoriquePourExports` et son `.sort`, sauf `chantier_territoire_jalon.ecart`.

- [ ] **Step 7 : lint et tests voisins**

Run :
- `pnpm exec prettier --write` sur les fichiers modifiés ;
- `pnpm lint` ;
- `pnpm exec vitest run --project server-integration src/server/chantiers/__tests__/infrastructure/adapters/PrismaIndicateurRepository.integration.test.ts`.

Expected : lint sans erreur ; tous les tests du repository passent.

- [ ] **Step 8 : commit, seulement sur demande explicite de l'utilisateur**

Demander le ticket Jira pour le scope. Message : `fix(PIL-XXXX): les filtres de l'export historique des indicateurs lisent le jalon par défaut`, terminé par la ligne `Co-Authored-By` en vigueur.
