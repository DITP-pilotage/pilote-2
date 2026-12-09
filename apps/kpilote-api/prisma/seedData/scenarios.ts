// Scénarios de test : sur quelques individus d'indicateurs existants, une série
// et des objectifs écrits à la main remplacent ceux que les générateurs
// produisent (seedData/geo.ts, seedData/indicateursAxes.ts). Chaque scénario
// porte un cas du calcul des valeurs et des taux de progression (cf.
// docs/architecture/decisions/0002-valeurs-et-taux-de-progression-kpilote.md),
// avec des nombres ronds pour que le résultat se vérifie de tête.
//
// Les individus sont choisis pour que les agrégats se lisent aussi : la Corse
// (DEPT-2A, DEPT-2B), la Bretagne (DEPT-22, DEPT-29, DEPT-35, DEPT-56) et les
// départements d'outre-mer, seuls dans leur région.
//
// Un individu cité ici perd toute sa série générée pour l'indicateur : le
// scénario fait foi, y compris quand il ne contient aucune valeur.

type Valeur = { date: string; valeur: number }
type Objectif = { dateCible: string; valeurCible: number }

type ScenarioSansAxe = {
  indicateur: string
  individu: string
  // Ce que le scénario montre, et le taux attendu sur la dernière valeur.
  description: string
  valeurs: ReadonlyArray<Valeur>
  objectifs: ReadonlyArray<Objectif>
}

type ScenarioAxes = {
  indicateur: string
  individu: string
  description: string
  // Une série par combinaison de modalités feuilles, une par axe, dans l'ordre
  // des axes de l'indicateur.
  valeurs: ReadonlyArray<{ modalites: ReadonlyArray<string>; points: ReadonlyArray<Valeur> }>
  objectifs: ReadonlyArray<Objectif>
}

const JANVIER = '2025-01-01'
const AVRIL = '2025-04-01'
const JUILLET = '2025-07-01'
const OCTOBRE = '2025-10-01'
const FIN_2025 = '2025-12-01'

const finAnnee = (valeurCible: number): ReadonlyArray<Objectif> => [
  { dateCible: FIN_2025, valeurCible },
]

// IND-004, Délai de traitement préfectures : à la baisse, sans axe, départements
// saisis, régions et France en moyenne.
const INDICATEUR_BAISSE = 'IND-004'
// IND-005, Effectif police nationale : à la hausse, sans axe, départements
// saisis, régions et France en somme.
const INDICATEUR_HAUSSE = 'IND-005'

export const scenariosSansAxe: ReadonlyArray<ScenarioSansAxe> = [
  // ── À la baisse : taux = chemin parcouru depuis la première valeur ──────────
  {
    indicateur: INDICATEUR_BAISSE,
    individu: 'DEPT-2A',
    description: 'Série arrêtée en juillet. De 20 à 16, cible 10 : 40 %.',
    valeurs: [
      { date: JANVIER, valeur: 20 },
      { date: AVRIL, valeur: 18 },
      { date: JUILLET, valeur: 16 },
    ],
    objectifs: finAnnee(10),
  },
  {
    indicateur: INDICATEUR_BAISSE,
    individu: 'DEPT-2B',
    description:
      'Série qui ne commence qu’en avril : valeur initiale à 04/2025. De 30 à 22, cible 12 : 44,44 %. ' +
      'La Corse (REG-94) part donc d’une valeur partielle (20, DEPT-2A seul), puis reporte la ' +
      'dernière valeur de DEPT-2A en octobre : 20, 24, 21, 19, cible 11, soit 11,11 %.',
    valeurs: [
      { date: AVRIL, valeur: 30 },
      { date: JUILLET, valeur: 26 },
      { date: OCTOBRE, valeur: 22 },
    ],
    objectifs: finAnnee(12),
  },
  {
    indicateur: INDICATEUR_BAISSE,
    individu: 'DEPT-971',
    description:
      'Cible (25) au-dessus de la valeur initiale (20) : pas de taux, l’objectif reste affiché.',
    valeurs: [
      { date: JANVIER, valeur: 20 },
      { date: OCTOBRE, valeur: 15 },
    ],
    objectifs: finAnnee(25),
  },
  {
    indicateur: INDICATEUR_BAISSE,
    individu: 'DEPT-972',
    description: 'Valeur repassée au-dessus de la valeur initiale (20 puis 24), cible 10 : 0 %.',
    valeurs: [
      { date: JANVIER, valeur: 20 },
      { date: OCTOBRE, valeur: 24 },
    ],
    objectifs: finAnnee(10),
  },
  {
    indicateur: INDICATEUR_BAISSE,
    individu: 'DEPT-973',
    description: 'Valeur passée sous la cible (20 puis 8, cible 10) : 100 %.',
    valeurs: [
      { date: JANVIER, valeur: 20 },
      { date: OCTOBRE, valeur: 8 },
    ],
    objectifs: finAnnee(10),
  },
  {
    indicateur: INDICATEUR_BAISSE,
    individu: 'DEPT-974',
    description: 'Une seule valeur : elle est sa propre valeur initiale, 0 %.',
    valeurs: [{ date: JANVIER, valeur: 20 }],
    objectifs: finAnnee(10),
  },
  {
    indicateur: INDICATEUR_BAISSE,
    individu: 'DEPT-976',
    description: 'Des valeurs, aucun objectif : « Cible non renseignée ».',
    valeurs: [
      { date: JANVIER, valeur: 20 },
      { date: OCTOBRE, valeur: 15 },
    ],
    objectifs: [],
  },
  {
    indicateur: INDICATEUR_BAISSE,
    individu: 'DEPT-22',
    description:
      'Deux objectifs successifs (16 fin 2024, 10 fin 2025). Le taux se lit point par point avec ' +
      'la cible applicable : 0 %, 50 %, 50 %, 70 %.',
    valeurs: [
      { date: '2024-01-01', valeur: 20 },
      { date: '2024-07-01', valeur: 18 },
      { date: JANVIER, valeur: 15 },
      { date: JUILLET, valeur: 13 },
    ],
    objectifs: [
      { dateCible: '2024-12-01', valeurCible: 16 },
      { dateCible: FIN_2025, valeurCible: 10 },
    ],
  },
  {
    indicateur: INDICATEUR_BAISSE,
    individu: 'DEPT-29',
    description: 'Cible à 0, autorisée à la baisse. De 20 à 5 : 75 %.',
    valeurs: [
      { date: JANVIER, valeur: 20 },
      { date: OCTOBRE, valeur: 5 },
    ],
    objectifs: finAnnee(0),
  },
  {
    indicateur: INDICATEUR_BAISSE,
    individu: 'DEPT-35',
    description:
      'Deux saisies en juin : la plus récente du mois compte (17). De 20 à 17, cible 10 : 30 %.',
    valeurs: [
      { date: JANVIER, valeur: 20 },
      { date: '2025-06-01', valeur: 18 },
      { date: '2025-06-20', valeur: 17 },
    ],
    objectifs: finAnnee(10),
  },
  {
    indicateur: INDICATEUR_BAISSE,
    individu: 'DEPT-56',
    description:
      'Un objectif, aucune valeur : la cible (10) est rendue sans taux, la série de taux reste vide. ' +
      'La Bretagne (REG-53) se calcule sur trois départements sur quatre.',
    valeurs: [],
    objectifs: finAnnee(10),
  },

  // ── À la hausse : taux = valeur / cible ───────────────────────────────────────
  {
    indicateur: INDICATEUR_HAUSSE,
    individu: 'DEPT-971',
    description: 'Cible à 0 : pas de taux à la hausse.',
    valeurs: [
      { date: JANVIER, valeur: 40 },
      { date: OCTOBRE, valeur: 50 },
    ],
    objectifs: finAnnee(0),
  },
  {
    indicateur: INDICATEUR_HAUSSE,
    individu: 'DEPT-972',
    description: 'Cible dépassée (95 pour 80) : plafonné à 100 %.',
    valeurs: [
      { date: JANVIER, valeur: 60 },
      { date: OCTOBRE, valeur: 95 },
    ],
    objectifs: finAnnee(80),
  },
  {
    indicateur: INDICATEUR_HAUSSE,
    individu: 'DEPT-973',
    description: 'Troncature : 20 pour 30 donne 66,66 %, pas 66,67 %.',
    valeurs: [{ date: OCTOBRE, valeur: 20 }],
    objectifs: finAnnee(30),
  },
  {
    indicateur: INDICATEUR_HAUSSE,
    individu: 'DEPT-974',
    description: 'Des valeurs, aucun objectif : « Cible non renseignée ».',
    valeurs: [
      { date: JANVIER, valeur: 40 },
      { date: OCTOBRE, valeur: 50 },
    ],
    objectifs: [],
  },
  {
    indicateur: INDICATEUR_HAUSSE,
    individu: 'DEPT-976',
    description: 'Une seule valeur (30 pour 60) : 50 %.',
    valeurs: [{ date: OCTOBRE, valeur: 30 }],
    objectifs: finAnnee(60),
  },
  {
    indicateur: INDICATEUR_HAUSSE,
    individu: 'DEPT-2A',
    description: '120 pour 200 : 60 %.',
    valeurs: [
      { date: JANVIER, valeur: 100 },
      { date: OCTOBRE, valeur: 120 },
    ],
    objectifs: finAnnee(200),
  },
  {
    indicateur: INDICATEUR_HAUSSE,
    individu: 'DEPT-2B',
    description:
      'Des valeurs, aucun objectif. La Corse (REG-94) a une valeur (100, 150, 200) mais pas ' +
      'd’objectif : un objectif agrégé demande celui de tous les enfants.',
    valeurs: [
      { date: AVRIL, valeur: 50 },
      { date: OCTOBRE, valeur: 80 },
    ],
    objectifs: [],
  },
  ...[
    { individu: 'DEPT-22', derniere: 20 },
    { individu: 'DEPT-29', derniere: 30 },
    { individu: 'DEPT-35', derniere: 40 },
    { individu: 'DEPT-56', derniere: 10 },
  ].map(({ individu, derniere }) => ({
    indicateur: INDICATEUR_HAUSSE,
    individu,
    description:
      `De 10 à ${derniere}, cible 40. La Bretagne (REG-53) somme ses quatre départements : ` +
      'de 40 à 100, cible 160, soit 62,5 %.',
    valeurs: [
      { date: JANVIER, valeur: 10 },
      { date: OCTOBRE, valeur: derniere },
    ],
    objectifs: finAnnee(40),
  })),
]

const FRAUDES = ['FR-TVA', 'FR-IR', 'FR-IS', 'FR-COTISATIONS', 'FR-PRESTATIONS'] as const
const FRAUDES_FISCALES = ['FR-TVA', 'FR-IR', 'FR-IS'] as const
const OPERATEURS = ['OP-ORANGE', 'OP-SFR', 'OP-FREE', 'OP-BOUYGUES'] as const

// La même série pour chaque modalité de la liste.
const pourChacune = (
  modalites: ReadonlyArray<string>,
  points: ReadonlyArray<Valeur>,
): ScenarioAxes['valeurs'] => modalites.map((modalite) => ({ modalites: [modalite], points }))

export const scenariosAxes: ReadonlyArray<ScenarioAxes> = [
  // ── IND-102, fraudes par type : à la baisse, un axe à deux niveaux ───────────
  {
    indicateur: 'IND-102',
    individu: 'DEPT-22',
    description:
      'Toutes les modalités à toutes les dates. Ensemble : 100, 90, 80, 70, cible 50, soit 60 %.',
    valeurs: pourChacune(FRAUDES, [
      { date: JANVIER, valeur: 20 },
      { date: AVRIL, valeur: 18 },
      { date: JUILLET, valeur: 16 },
      { date: OCTOBRE, valeur: 14 },
    ]),
    objectifs: finAnnee(50),
  },
  {
    indicateur: 'IND-102',
    individu: 'DEPT-29',
    description:
      'Valeurs partielles au départ : deux modalités sur cinq en janvier. Ensemble : 40, 100, 90, ' +
      '80, cible 20. La valeur initiale partielle (40) est sous toutes les suivantes : 0 %.',
    valeurs: [
      ...pourChacune(
        ['FR-TVA', 'FR-IR'],
        [
          { date: JANVIER, valeur: 20 },
          { date: AVRIL, valeur: 20 },
          { date: JUILLET, valeur: 18 },
          { date: OCTOBRE, valeur: 16 },
        ],
      ),
      ...pourChacune(
        ['FR-IS', 'FR-COTISATIONS', 'FR-PRESTATIONS'],
        [
          { date: AVRIL, valeur: 20 },
          { date: JUILLET, valeur: 18 },
          { date: OCTOBRE, valeur: 16 },
        ],
      ),
    ],
    objectifs: finAnnee(20),
  },
  {
    indicateur: 'IND-102',
    individu: 'DEPT-35',
    description:
      'Report : les deux fraudes sociales ne sont plus saisies après avril, leur dernière valeur ' +
      '(18) est reportée. Ensemble : 100, 90, 81, 72, cible 50, soit 56 %.',
    valeurs: [
      ...pourChacune(FRAUDES_FISCALES, [
        { date: JANVIER, valeur: 20 },
        { date: AVRIL, valeur: 18 },
        { date: JUILLET, valeur: 15 },
        { date: OCTOBRE, valeur: 12 },
      ]),
      ...pourChacune(
        ['FR-COTISATIONS', 'FR-PRESTATIONS'],
        [
          { date: JANVIER, valeur: 20 },
          { date: AVRIL, valeur: 18 },
        ],
      ),
    ],
    objectifs: finAnnee(50),
  },
  {
    indicateur: 'IND-102',
    individu: 'DEPT-56',
    description:
      'Une seule date (ensemble 100), cible 50 : 0 %. La Bretagne (REG-53) somme ses quatre ' +
      'départements : 340, 380, 351, 322, cible 170, soit 10,58 %.',
    valeurs: pourChacune(FRAUDES, [{ date: JANVIER, valeur: 20 }]),
    objectifs: finAnnee(50),
  },

  // ── IND-101, lignes fibre par opérateur : à la hausse, un axe plat ───────────
  {
    indicateur: 'IND-101',
    individu: 'DEPT-2A',
    description:
      'Une seule modalité renseignée (Orange). Ensemble : 100 puis 150, cible 300 : 50 %.',
    valeurs: pourChacune(
      ['OP-ORANGE'],
      [
        { date: JANVIER, valeur: 100 },
        { date: OCTOBRE, valeur: 150 },
      ],
    ),
    objectifs: finAnnee(300),
  },
  {
    indicateur: 'IND-101',
    individu: 'DEPT-2B',
    description:
      'Les quatre opérateurs. Ensemble : 100 puis 200, cible 400 : 50 %. La Corse (REG-94) : 200 ' +
      'puis 350, cible 700, soit 50 %.',
    valeurs: pourChacune(OPERATEURS, [
      { date: JANVIER, valeur: 25 },
      { date: OCTOBRE, valeur: 50 },
    ]),
    objectifs: finAnnee(400),
  },

  // ── IND-103, fraudes par opérateur et par type : à la hausse, deux axes ──────
  {
    indicateur: 'IND-103',
    individu: 'DEPT-2A',
    description:
      'Cube creux : deux combinaisons sur vingt. Ensemble : 30 puis 60, cible 120 : 50 %. Sur ' +
      'Orange seul : 10 puis 20. Sur les fraudes fiscales : l’ensemble, les deux combinaisons en ' +
      'font partie.',
    valeurs: [
      {
        modalites: ['OP-ORANGE', 'FR-TVA'],
        points: [
          { date: JANVIER, valeur: 10 },
          { date: OCTOBRE, valeur: 20 },
        ],
      },
      {
        modalites: ['OP-SFR', 'FR-IR'],
        points: [
          { date: JANVIER, valeur: 20 },
          { date: OCTOBRE, valeur: 40 },
        ],
      },
    ],
    objectifs: finAnnee(120),
  },
]

const scenarioKey = ({ indicateur, individu }: { indicateur: string; individu: string }): string =>
  `${indicateur}|${individu}`

const SCENARIO_KEYS = new Set([...scenariosSansAxe, ...scenariosAxes].map(scenarioKey))

const hasScenario = ({
  indicateurPublicId,
  individuPublicId,
}: {
  indicateurPublicId: string
  individuPublicId: string
}): boolean =>
  SCENARIO_KEYS.has(scenarioKey({ indicateur: indicateurPublicId, individu: individuPublicId }))

type ValeurSeed = {
  indicateurPublicId: string
  individuPublicId: string
  date: string
  valeur: number
}

// Remplace les séries générées des individus qui ont un scénario.
export const applyScenariosToValeurs = ({
  indicateurPublicId,
  valeurs,
}: {
  indicateurPublicId: string
  valeurs: ReadonlyArray<ValeurSeed>
}): ReadonlyArray<ValeurSeed> => [
  ...valeurs.filter((valeur) => !hasScenario(valeur)),
  ...scenariosSansAxe
    .filter((scenario) => scenario.indicateur === indicateurPublicId)
    .flatMap((scenario) =>
      scenario.valeurs.map(({ date, valeur }) => ({
        indicateurPublicId,
        individuPublicId: scenario.individu,
        date,
        valeur,
      })),
    ),
]

type ValeurAxesSeed = {
  individuPublicId: string
  modalitePublicIds: ReadonlyArray<string>
  date: string
  valeur: number
}

export const applyScenariosToValeursAxes = ({
  indicateurPublicId,
  valeurs,
}: {
  indicateurPublicId: string
  valeurs: ReadonlyArray<ValeurAxesSeed>
}): ReadonlyArray<ValeurAxesSeed> => [
  ...valeurs.filter(
    ({ individuPublicId }) => !hasScenario({ indicateurPublicId, individuPublicId }),
  ),
  ...scenariosAxes
    .filter((scenario) => scenario.indicateur === indicateurPublicId)
    .flatMap((scenario) =>
      scenario.valeurs.flatMap(({ modalites, points }) =>
        points.map(({ date, valeur }) => ({
          individuPublicId: scenario.individu,
          modalitePublicIds: modalites,
          date,
          valeur,
        })),
      ),
    ),
]

type ObjectifSeed = { individuPublicId: string; dateCible: string; valeurCible: number }

// Remplace les objectifs générés des individus qui ont un scénario, avec ou sans axe.
export const applyScenariosToObjectifs = <T extends ObjectifSeed>({
  indicateurPublicId,
  objectifs,
}: {
  indicateurPublicId: string
  objectifs: ReadonlyArray<T>
}): ReadonlyArray<ObjectifSeed> => [
  ...objectifs.filter(
    ({ individuPublicId }) => !hasScenario({ indicateurPublicId, individuPublicId }),
  ),
  ...[...scenariosSansAxe, ...scenariosAxes]
    .filter((scenario) => scenario.indicateur === indicateurPublicId)
    .flatMap((scenario) =>
      scenario.objectifs.map(({ dateCible, valeurCible }) => ({
        individuPublicId: scenario.individu,
        dateCible,
        valeurCible,
      })),
    ),
]
