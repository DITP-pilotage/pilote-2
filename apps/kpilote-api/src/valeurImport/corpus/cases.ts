import {
  type MotifPlanImpossible,
  type PlanTransformation,
  type Rapprochement,
  type TableauSource,
} from '@pilote/kpilote-shared/valeurImport'
import { type AxeCibles } from '@pilote/kpilote-shared/valeurImport/niveauxAxe'

import { type ImportContext } from '@/valeurImport/queries/getImportContext'

// Corpus des tests qui appellent Albert : pour chaque fichier, le plan de
// transformation attendu. Ajouter un cas ici dès qu'un fichier réel est mal lu.

export type CasCorpus = {
  nom: string
  nomFichier: string
  context: ImportContext
  tableau: TableauSource
  attendu: { plan: PlanTransformation } | { echec: MotifPlanImpossible[] }
}

const exact = (publicId: string): Rapprochement => ({ statut: 'RESOLU', publicId, par: 'EXACT' })
const llm = (publicId: string): Rapprochement => ({ statut: 'RESOLU', publicId, par: 'LLM' })
const INCONNU: Rapprochement = { statut: 'INCONNU' }

const departements = [
  { id: 'DEPT-01', nom: 'Ain' },
  { id: 'DEPT-02', nom: 'Aisne' },
  { id: 'DEPT-13', nom: 'Bouches-du-Rhône' },
  { id: 'DEPT-22', nom: "Côtes-d'Armor" },
  { id: 'DEPT-2A', nom: 'Corse-du-Sud' },
  { id: 'DEPT-2B', nom: 'Haute-Corse' },
  { id: 'DEPT-75', nom: 'Paris' },
  { id: 'DEPT-84', nom: 'Vaucluse' },
].map((departement) => ({ ...departement, referentiel: 'REF-DEPT' }))

// Une commune homonyme d'un opérateur : la colonne d'axe ne doit pas s'y tromper.
const individusAvecHomonyme = [
  ...departements,
  { id: 'COM-84087', nom: 'Orange', referentiel: 'REF-COM' },
]

const axeOperateur: AxeCibles = {
  id: 'AXE-OPERATEUR',
  nom: 'Opérateur',
  fonction: 'SUM',
  modalites: [
    { id: 'OP-BOUYGUES', nom: 'Bouygues Telecom', parent: null },
    { id: 'OP-FREE', nom: 'Free', parent: null },
    { id: 'OP-ORANGE', nom: 'Orange', parent: null },
    { id: 'OP-SFR', nom: 'SFR', parent: null },
  ],
}

const axeTechnologie: AxeCibles = {
  id: 'AXE-TECHNO',
  nom: 'Technologie',
  fonction: 'SUM',
  modalites: [
    { id: 'TECH-4G', nom: '4G', parent: null },
    { id: 'TECH-5G', nom: '5G', parent: null },
  ],
}

const emissions = { nom: 'Émissions de gaz à effet de serre', unite: null }
const couverture = { nom: 'Couverture mobile du territoire', unite: 'POURCENTAGE' }
const tauxEmploi = { nom: 'Taux d’emploi', unite: 'POURCENTAGE' }

// Un axe sans calcul : chaque niveau se saisit, « Tous » compris.
const axeAge: AxeCibles = {
  id: 'AXE-AGE',
  nom: 'Âge',
  fonction: 'NONE',
  modalites: [
    { id: 'AGE-15-24', nom: '15-24 ans', parent: 'AGE-JEUNES' },
    { id: 'AGE-25-54', nom: '25-54 ans', parent: null },
    { id: 'AGE-JEUNES', nom: 'Jeunes', parent: null },
  ],
}

export const corpus: CasCorpus[] = [
  {
    nom: 'valeurs en lignes, abréviations et libellé ambigu',
    nomFichier: 'emissions_departements.csv',
    context: { indicateur: emissions, cibles: { individus: departements, axes: [] } },
    tableau: {
      entetes: ['Département', 'Période', 'Émissions (kt CO2)'],
      lignes: [
        ['Ain', '2022', '1 250,5'],
        ['Ain', '2023', '1 198,0'],
        ['Bdr', '2022', '9 840,2'],
        ['Bdr', '2023', '9 512,7'],
        ['Cotes d Armor', '2023', '2 104,3'],
        ['Corse', '2023', '880,1'],
        ['Total France', '2023', '401 000'],
      ],
    },
    attendu: {
      plan: {
        individu: {
          colonne: 'Département',
          rapprochements: {
            Ain: exact('DEPT-01'),
            Bdr: llm('DEPT-13'),
            'Cotes d Armor': exact('DEPT-22'),
            Corse: { statut: 'AMBIGU', candidats: ['DEPT-2A', 'DEPT-2B'] },
            'Total France': INCONNU,
          },
        },
        axes: [],
        valeurs: {
          disposition: 'LIGNES',
          colonneDate: 'Période',
          colonneValeur: 'Émissions (kt CO2)',
        },
      },
    },
  },
  {
    nom: 'dates en colonnes',
    nomFichier: 'emissions_par_annee.xlsx',
    context: { indicateur: emissions, cibles: { individus: departements, axes: [] } },
    tableau: {
      entetes: ['Département', '2021', '2022', '2023'],
      lignes: [
        ['Ain', 1301.2, 1250.5, 1198],
        ['Aisne', 2210, 2188.4, 2101.9],
        ['Paris', 5400.1, 5210, 5033.6],
        ['Vaucluse', 1820, 1795.5, null],
      ],
    },
    attendu: {
      plan: {
        individu: {
          colonne: 'Département',
          rapprochements: {
            Ain: exact('DEPT-01'),
            Aisne: exact('DEPT-02'),
            Paris: exact('DEPT-75'),
            Vaucluse: exact('DEPT-84'),
          },
        },
        axes: [],
        valeurs: {
          disposition: 'COLONNES',
          colonnes: [
            { colonne: '2021', date: '2021-01-01' },
            { colonne: '2022', date: '2022-01-01' },
            { colonne: '2023', date: '2023-01-01' },
          ],
        },
      },
    },
  },
  {
    nom: 'export PPG avec un type de valeur',
    nomFichier: 'export_ppg_indicateur.csv',
    context: { indicateur: emissions, cibles: { individus: departements, axes: [] } },
    tableau: {
      entetes: ['territoire_code', 'date_valeur', 'type_valeur', 'valeur'],
      lignes: [
        ['DEPT-01', '2020-12-31', 'vi', 1400],
        ['DEPT-01', '2023-12-31', 'va', 1198],
        ['DEPT-01', '2026-12-31', 'vc', 1000],
        ['DEPT-75', '2020-12-31', 'vi', 5600],
        ['DEPT-75', '2023-12-31', 'va', 5033.6],
        ['DEPT-75', '2026-12-31', 'vc', 4500],
      ],
    },
    attendu: {
      plan: {
        individu: {
          colonne: 'territoire_code',
          rapprochements: { 'DEPT-01': exact('DEPT-01'), 'DEPT-75': exact('DEPT-75') },
        },
        axes: [],
        valeurs: { disposition: 'LIGNES', colonneDate: 'date_valeur', colonneValeur: 'valeur' },
        filtre: { colonne: 'type_valeur', valeursRetenues: ['va'] },
      },
    },
  },
  {
    nom: 'deux axes, dates en colonnes, homonyme entre axe et individu',
    nomFichier: 'couverture_mobile_arcep.xlsx',
    context: {
      indicateur: couverture,
      cibles: { individus: individusAvecHomonyme, axes: [axeOperateur, axeTechnologie] },
    },
    tableau: {
      entetes: ['Dpt', 'Opérateur', 'Techno', '2022', '2023', '2024'],
      lignes: [
        ['Ain', 'Orange', '4G', 96.4, 97.1, 98],
        ['Ain', 'SFR', '4G', 93.2, 94.8, 95.6],
        ['Ain', 'Bouygues', '5G', 22.1, 37.5, 51.3],
        ['Vaucluse', 'Free Mobile', '4G', 89.5, 91.2, 92.7],
        ['Vaucluse', 'MVNO', '4G', 60.1, 62.5, 64],
      ],
    },
    attendu: {
      plan: {
        individu: {
          colonne: 'Dpt',
          rapprochements: { Ain: exact('DEPT-01'), Vaucluse: exact('DEPT-84') },
        },
        axes: [
          {
            axe: 'AXE-OPERATEUR',
            colonne: 'Opérateur',
            rapprochements: {
              Orange: exact('OP-ORANGE'),
              SFR: exact('OP-SFR'),
              Bouygues: llm('OP-BOUYGUES'),
              'Free Mobile': llm('OP-FREE'),
              MVNO: INCONNU,
            },
          },
          {
            axe: 'AXE-TECHNO',
            colonne: 'Techno',
            rapprochements: { '4G': exact('TECH-4G'), '5G': exact('TECH-5G') },
          },
        ],
        valeurs: {
          disposition: 'COLONNES',
          colonnes: [
            { colonne: '2022', date: '2022-01-01' },
            { colonne: '2023', date: '2023-01-01' },
            { colonne: '2024', date: '2024-01-01' },
          ],
        },
      },
    },
  },
  {
    nom: 'axe de l’indicateur absent du fichier',
    nomFichier: 'couverture_sans_operateur.csv',
    context: {
      indicateur: couverture,
      cibles: { individus: departements, axes: [axeOperateur] },
    },
    tableau: {
      entetes: ['Département', 'Année', 'Taux de couverture'],
      lignes: [
        ['Ain', '2023', '97,1'],
        ['Paris', '2023', '99,8'],
      ],
    },
    attendu: { echec: ['AXE_SANS_COLONNE'] },
  },
  {
    nom: 'axe sans calcul absent du fichier : les valeurs portent sur « Tous »',
    nomFichier: 'taux_emploi.csv',
    context: { indicateur: tauxEmploi, cibles: { individus: departements, axes: [axeAge] } },
    tableau: {
      entetes: ['Département', 'Année', 'Taux'],
      lignes: [
        ['Ain', '2023', '71,2'],
        ['Paris', '2023', '68,9'],
      ],
    },
    attendu: {
      plan: {
        individu: {
          colonne: 'Département',
          rapprochements: { Ain: exact('DEPT-01'), Paris: exact('DEPT-75') },
        },
        axes: [],
        valeurs: { disposition: 'LIGNES', colonneDate: 'Année', colonneValeur: 'Taux' },
      },
    },
  },
  {
    nom: 'axe sans calcul : « Tous » et modalité parente dans le fichier',
    nomFichier: 'taux_emploi_par_age.csv',
    context: { indicateur: tauxEmploi, cibles: { individus: departements, axes: [axeAge] } },
    tableau: {
      entetes: ['Département', 'Tranche d’âge', 'Année', 'Taux'],
      lignes: [
        ['Ain', '15-24 ans', '2023', '34,1'],
        ['Ain', 'Jeunes', '2023', '41,0'],
        ['Ain', 'Ensemble', '2023', '71,2'],
        ['Ain', 'Tous âges', '2023', '71,2'],
      ],
    },
    attendu: {
      plan: {
        individu: { colonne: 'Département', rapprochements: { Ain: exact('DEPT-01') } },
        axes: [
          {
            axe: 'AXE-AGE',
            colonne: 'Tranche d’âge',
            rapprochements: {
              '15-24 ans': exact('AGE-15-24'),
              Jeunes: exact('AGE-JEUNES'),
              Ensemble: exact('*'),
              'Tous âges': llm('*'),
            },
          },
        ],
        valeurs: { disposition: 'LIGNES', colonneDate: 'Année', colonneValeur: 'Taux' },
      },
    },
  },
  {
    nom: 'fichier sans valeur exploitable',
    nomFichier: 'annuaire_referents.csv',
    context: { indicateur: emissions, cibles: { individus: departements, axes: [] } },
    tableau: {
      entetes: ['Nom du référent', 'Courriel', 'Commentaire'],
      lignes: [
        ['Camille Martin', 'camille.martin@example.gouv.fr', 'À relancer en septembre'],
        ['Sacha Durand', 'sacha.durand@example.gouv.fr', 'Dossier complet'],
      ],
    },
    attendu: {
      echec: ['PAS_D_INDIVIDU', 'PAS_DE_DATE', 'PAS_DE_VALEUR', 'STRUCTURE_NON_RECONNUE'],
    },
  },
]
