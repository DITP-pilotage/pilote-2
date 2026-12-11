import { z } from 'zod'

import { dateSchema } from './dates'
import { fonctionAgregationAxeSchema } from './axe'
import { individusCsvSchema } from './individusCsv'
import { createPaginatedApiListSchema, idsFilterSchema, listQuerySchema } from './pagination'
import { axePublicIdSchema, indicateurPublicIdSchema, referentielPublicIdSchema } from './publicIds'
import { responsableApiModelSchema } from './responsable'
import { situationFiltersQuerySchema } from './situation'

export const indicateurVisibiliteSchema = z
  .enum(['PUBLIC', 'PRIVE'])
  .describe(
    "Visibilité de l'indicateur. PUBLIC : accessible en lecture à tout principal authentifié. PRIVE : accessible uniquement aux principals disposant d'une permission explicite.",
  )
export type IndicateurVisibilite = z.infer<typeof indicateurVisibiliteSchema>

export const fonctionAgregationSchema = z
  .enum(['SUM', 'AVG', 'NONE'])
  .describe(
    "Fonction d'agrégation appliquée pour calculer la valeur d'un parent à partir des valeurs " +
      'de ses enfants. `SUM` = somme des contributions des enfants. `AVG` = moyenne arithmétique ' +
      "simple (non pondérée) des contributions connues. `NONE` = pas d'agrégation : la valeur doit " +
      "être saisie directement pour ce référentiel, elle n'est jamais dérivée depuis les enfants.",
  )
export type FonctionAgregation = z.infer<typeof fonctionAgregationSchema>

// Catalogue plateforme des unités, ordonné par famille (numéraires, durée,
// spatiales, taux, monétaires, autres) pour un affichage groupé dans les
// sélecteurs. Catalogue fermé, étendu par déploiement.
export const UNITES_INDICATEUR = [
  // Numéraires
  'VALEUR_UNITAIRE',
  'MILLIONS',
  'ETP',
  'ETPT',
  // Durée
  'HEURES',
  'MINUTES',
  'JOURS',
  'MOIS',
  'ANNEES',
  // Spatiales
  'HECTARES',
  'METRE',
  'KILOMETRE',
  'METRE_CARRE',
  'KILOMETRE_CARRE',
  // Taux
  'POINTS',
  'POURCENTAGE',
  // Monétaires
  'EURO',
  'MILLIONS_EUROS',
  'MILLIARDS_EUROS',
  // Autres
  'MEGAWATT',
  'GIGAWATT',
  'TONNES',
  'TONNES_CO2',
  'TERAWATT',
  'LITRES',
  'ELEVES',
  'CLASSES',
  'REPAS',
] as const
export type UniteIndicateurCode = (typeof UNITES_INDICATEUR)[number]

export const uniteIndicateurCodeSchema = z
  .enum(UNITES_INDICATEUR)
  .describe(
    "Code de l'unité de mesure de l'indicateur. Catalogue plateforme, fermé, étendu par déploiement.",
  )

// `abbreviation: null` = unité sans symbole à suffixer (compte brut, ex.
// « Valeur unitaire »). Les unités « mots » (élèves, classes, repas) portent le
// mot en abréviation pour rester lisibles suffixées à une valeur.
export const UNITES_INDICATEUR_CONFIG = {
  // Numéraires
  VALEUR_UNITAIRE: { libelle: 'Valeur unitaire', abbreviation: null },
  MILLIONS: { libelle: 'Millions', abbreviation: 'M' },
  ETP: { libelle: 'ETP', abbreviation: 'ETP' },
  ETPT: { libelle: 'ETPT', abbreviation: 'ETPT' },
  // Durée
  HEURES: { libelle: 'Heures', abbreviation: 'h' },
  MINUTES: { libelle: 'Minutes', abbreviation: 'min' },
  JOURS: { libelle: 'Jours', abbreviation: 'j' },
  MOIS: { libelle: 'Mois', abbreviation: 'mois' },
  ANNEES: { libelle: 'Années', abbreviation: 'ans' },
  // Spatiales
  HECTARES: { libelle: 'Hectares', abbreviation: 'ha' },
  METRE: { libelle: 'Mètre', abbreviation: 'm' },
  KILOMETRE: { libelle: 'Kilomètre', abbreviation: 'km' },
  METRE_CARRE: { libelle: 'Mètre carré', abbreviation: 'm²' },
  KILOMETRE_CARRE: { libelle: 'Kilomètre carré', abbreviation: 'km²' },
  // Taux
  POINTS: { libelle: 'Points', abbreviation: 'pts' },
  POURCENTAGE: { libelle: 'Pourcentage', abbreviation: '%' },
  // Monétaires
  EURO: { libelle: 'Euro', abbreviation: '€' },
  MILLIONS_EUROS: { libelle: "Millions d'€", abbreviation: 'M€' },
  MILLIARDS_EUROS: { libelle: "Milliards d'€", abbreviation: 'Md€' },
  // Autres
  MEGAWATT: { libelle: 'Megawatt', abbreviation: 'MW' },
  GIGAWATT: { libelle: 'Gigawatt', abbreviation: 'GW' },
  TONNES: { libelle: 'Tonnes', abbreviation: 't' },
  TONNES_CO2: { libelle: 'Tonnes équivalents CO2', abbreviation: 'tCO2e' },
  TERAWATT: { libelle: 'Térawatt', abbreviation: 'TW' },
  LITRES: { libelle: 'Litres', abbreviation: 'L' },
  ELEVES: { libelle: 'Élèves', abbreviation: 'élèves' },
  CLASSES: { libelle: 'Classes', abbreviation: 'classes' },
  REPAS: { libelle: 'Repas', abbreviation: 'repas' },
} satisfies Record<UniteIndicateurCode, { libelle: string; abbreviation: string | null }>

export const uniteIndicateurApiModelSchema = z
  .object({
    code: uniteIndicateurCodeSchema,
    libelle: z.string().describe("Libellé affichable de l'unité (français)."),
    abbreviation: z
      .string()
      .nullable()
      .describe(
        "Abréviation de l'unité à suffixer aux valeurs (ex. `%`, `ans`), ou `null` " +
          'pour une unité sans symbole (compte brut, ex. « Valeur unitaire »).',
      ),
  })
  .describe("Unité de mesure d'un indicateur, sérialisée enrichie pour les clients API.")
export type UniteIndicateurApiModel = z.infer<typeof uniteIndicateurApiModelSchema>

export const SENS_SOUHAITES = ['HAUSSE', 'BAISSE'] as const
export type SensSouhaite = (typeof SENS_SOUHAITES)[number]

export const SENS_SOUHAITE_LABELS: Record<SensSouhaite, string> = {
  HAUSSE: 'À la hausse',
  BAISSE: 'À la baisse',
}

// Aide affichée avec le libellé (formulaire admin, fiche indicateur).
export const SENS_SOUHAITE_HINTS: Record<SensSouhaite, string> = {
  HAUSSE: 'Une valeur plus élevée est favorable',
  BAISSE: 'Une valeur plus faible est favorable',
}

export const sensSouhaiteSchema = z
  .enum(SENS_SOUHAITES)
  .describe(
    "Sens d'évolution souhaité de l'indicateur. `HAUSSE` : une valeur plus élevée est favorable. " +
      '`BAISSE` : une valeur plus faible est favorable. Vaut pour tous les individus et référentiels, ' +
      "ne dépend pas de l'évolution constatée, et sa modification ne change aucune valeur d'avancement ni cible.",
  )

export const cibleAttendueSchema = z
  .boolean()
  .describe(
    "Indique si l'indicateur attend une cible. `true` : un individu sans cible est en défaut de cible. " +
      "`false` : l'absence de cible est normale. Vaut pour tous les individus et référentiels, et sa " +
      'modification ne change aucune valeur, aucune cible saisie ni aucun taux de progression.',
  )

export const configurationIndicateurReferentielSchema = z
  .object({
    id: referentielPublicIdSchema,
    fonctionAgregation: fonctionAgregationSchema,
  })
  .describe("Configuration d'un indicateur sur un référentiel donné.")
export type ConfigurationIndicateurReferentiel = z.infer<
  typeof configurationIndicateurReferentielSchema
>

// --- Axes d'un indicateur ----------------------------------------------------

export const declarationAxeIndicateurSchema = z
  .object({
    id: axePublicIdSchema,
    fonction: fonctionAgregationAxeSchema,
  })
  .describe('Déclaration d’un axe sur un indicateur.')
export type DeclarationAxeIndicateur = z.infer<typeof declarationAxeIndicateurSchema>

export const declarationAxeIndicateurApiModelSchema = declarationAxeIndicateurSchema.extend({
  nom: z.string().describe('Nom lisible de l’axe.'),
})
export type DeclarationAxeIndicateurApiModel = z.infer<
  typeof declarationAxeIndicateurApiModelSchema
>

export const configurationIndicateurReferentielApiModelSchema =
  configurationIndicateurReferentielSchema.extend({
    nom: z.string().describe('Nom lisible du référentiel associé.'),
  })
export type ConfigurationIndicateurReferentielApiModel = z.infer<
  typeof configurationIndicateurReferentielApiModelSchema
>

export const PERIODES_MISE_A_JOUR = [
  'QUOTIDIENNE',
  'HEBDOMADAIRE',
  'BIMENSUELLE',
  'MENSUELLE',
  'TRIMESTRIELLE',
  'SEMESTRIELLE',
  'ANNUELLE',
  'AUCUNE',
] as const
export type PeriodeMiseAJour = (typeof PERIODES_MISE_A_JOUR)[number]

// Libellés d'affichage des périodes, partagés entre l'admin (formulaire) et la
// webapp (fiche indicateur) pour éviter la divergence.
export const PERIODE_MISE_A_JOUR_LABELS: Record<PeriodeMiseAJour, string> = {
  QUOTIDIENNE: 'Quotidienne',
  HEBDOMADAIRE: 'Hebdomadaire',
  BIMENSUELLE: 'Bimensuelle',
  MENSUELLE: 'Mensuelle',
  TRIMESTRIELLE: 'Trimestrielle',
  SEMESTRIELLE: 'Semestrielle',
  ANNUELLE: 'Annuelle',
  AUCUNE: 'Aucune',
}

export const periodeMiseAJourSchema = z
  .enum(PERIODES_MISE_A_JOUR)
  .describe('Période de mise à jour planifiée des valeurs de cet indicateur.')

export const indicateurSourceUrlSchema = z
  .url({ protocol: /^https$/, error: 'URL https invalide' })
  .describe('URL de la source des données. Doit utiliser le protocole https.')

export const UNITES_DUREE = ['JOURS', 'SEMAINES', 'MOIS', 'ANNEES'] as const
export type UniteDuree = (typeof UNITES_DUREE)[number]

// Libellés d'affichage des unités de durée, partagés admin (formulaire) et
// webapp (fiche indicateur) pour éviter la divergence.
export const UNITE_DUREE_LABELS: Record<UniteDuree, string> = {
  JOURS: 'jour(s)',
  SEMAINES: 'semaine(s)',
  MOIS: 'mois',
  ANNEES: 'an(s)',
}

export const uniteDureeSchema = z
  .enum(UNITES_DUREE)
  .describe("Unité de durée d'un délai (jours, semaines, mois, années).")

export const delaiMiseADispositionSchema = z
  .object({
    nombre: z.int().min(1).describe("Nombre d'unités du délai (entier ≥ 1)."),
    unite: uniteDureeSchema,
  })
  .describe("Délai entre la date théorique d'une valeur et sa mise à disposition effective.")
export type DelaiMiseADisposition = z.infer<typeof delaiMiseADispositionSchema>

export const indicateurMetadonneesSchema = z.object({
  description: z.string().nullable().describe("Description libre de l'indicateur."),
  methodeCalcul: z
    .string()
    .nullable()
    .describe('Méthode de calcul utilisée pour produire la valeur.'),
  sourceDonnees: z.string().nullable().describe('Nom de la source des données.'),
  sourceUrl: indicateurSourceUrlSchema
    .nullable()
    .describe('URL de la source des données. Doit utiliser le protocole https.'),
  periodeMiseAJour: periodeMiseAJourSchema.nullable().describe('Période de mise à jour.'),
  jourMiseAJour: z.int().min(1).max(31).nullable().describe('Jour de mise à jour entre 1 et 31.'),
  delaiMiseADisposition: delaiMiseADispositionSchema
    .nullable()
    .describe('Délai de mise à disposition, ou `null` si non renseigné.'),
})
export type IndicateurMetadonnees = z.infer<typeof indicateurMetadonneesSchema>

export const indicateurApiModelSchema = z.object({
  id: indicateurPublicIdSchema,
  nom: z.string().describe("Nom lisible de l'indicateur."),
  visibilite: indicateurVisibiliteSchema,
  unite: uniteIndicateurApiModelSchema
    .nullable()
    .describe(
      "Unité de mesure de l'indicateur, ou `null` si non renseignée (valeur brute, sans unité).",
    ),
  sensSouhaite: sensSouhaiteSchema,
  cibleAttendue: cibleAttendueSchema,
  ...indicateurMetadonneesSchema.shape,
  referentiels: z
    .array(configurationIndicateurReferentielApiModelSchema)
    .describe(
      'Configurations de cet indicateur sur chaque référentiel associé, triées par `id` ASC. ' +
        'Tableau vide si aucun référentiel.',
    ),
  axes: z
    .array(declarationAxeIndicateurApiModelSchema)
    .describe(
      'Axes qui découpent l’indicateur en plus du territoire, dans l’ordre de déclaration (ordre dans lequel les axes se combinent entre eux). Vide pour un indicateur sans axe.',
    ),
  responsables: z
    .array(responsableApiModelSchema)
    .describe(
      "Utilisateurs désignés responsables de l'indicateur, triés par ordre d'assignation (createdAt ASC).",
    ),
  dateDerniereValeur: dateSchema
    .nullable()
    .describe(
      'Date ISO YYYY-MM-DD de la dernière valeur connue (MAX, tous individus), ou `null` si aucune valeur.',
    ),
  dateProchaineValeur: dateSchema
    .nullable()
    .describe(
      'Date ISO YYYY-MM-DD de la prochaine valeur théorique (dernière valeur + période), ou `null`.',
    ),
  dateMiseADisposition: dateSchema
    .nullable()
    .describe('Date ISO YYYY-MM-DD de mise à disposition (prochaine valeur + délai), ou `null`.'),
  createdAt: z.string().datetime().describe('Date ISO 8601 de création.'),
  updatedAt: z.string().datetime().describe('Date ISO 8601 de dernière mise à jour.'),
})
export type IndicateurApiModel = z.infer<typeof indicateurApiModelSchema>

export const indicateurListApiModelSchema = createPaginatedApiListSchema(indicateurApiModelSchema)
export type IndicateurListApiModel = z.infer<typeof indicateurListApiModelSchema>

// Nombre d'indicateurs qu'un utilisateur peut épingler sur son tableau de bord :
// la section des épinglés n'est pas paginée.
export const MAX_INDICATEURS_EPINGLES = 20

export const listIndicateursQuerySchema = listQuerySchema
  .extend({
    rechercheIdentifiant: z
      .string()
      .optional()
      .describe("Filtre case-insensitive sur l'identifiant public (`publicId`, ex. `IND-01`)."),
    ids: idsFilterSchema(indicateurPublicIdSchema, 'IND-001,IND-002'),
    acces: z
      .enum(['attribue'])
      .optional()
      .describe(
        "`attribue` : ne garde que les indicateurs sur lesquels le principal a une permission, directe ou via une collection. Les indicateurs visibles seulement parce qu'ils sont publics sont exclus.",
      ),
    individus: individusCsvSchema
      .optional()
      .describe(
        'Sélection d’individus séparés par une virgule (ex. DEPT-84,BV-05), qui sert au tri sans ' +
          'rien filtrer : les indicateurs liés au référentiel d’un individu sélectionné passent en ' +
          'tête, puis les autres, chaque groupe trié par identifiant. Un individu inconnu renvoie ' +
          'une 404. Le curseur ne vaut que pour la sélection qui l’a produit.',
      ),
    epingle: z
      .stringbool()
      .optional()
      .describe(
        'Filtre sur les épingles de l’utilisateur courant : `true` ne garde que les indicateurs ' +
          'qu’il a épinglés, `false` que les autres. Absent, la liste ne tient pas compte des ' +
          'épingles. Une clé API n’a pas d’épingle.',
      ),
  })
  .extend(situationFiltersQuerySchema.shape)
export type ListIndicateursQuery = z.infer<typeof listIndicateursQuerySchema>

export const countIndicateurSituationsQuerySchema = listIndicateursQuerySchema.pick({
  recherche: true,
  rechercheIdentifiant: true,
  ids: true,
  acces: true,
  individus: true,
  confiances: true,
  alertes: true,
})
export type CountIndicateurSituationsQuery = z.infer<typeof countIndicateurSituationsQuerySchema>

export const upsertIndicateurBodySchema = z.object({
  nom: z.string().min(1).describe("Nom lisible de l'indicateur."),
  visibilite: indicateurVisibiliteSchema,
  unite: uniteIndicateurCodeSchema
    .nullable()
    .describe(
      "Code de l'unité de mesure de l'indicateur, ou `null` pour effacer / ne pas renseigner (valeur brute, sans unité).",
    ),
  sensSouhaite: sensSouhaiteSchema,
  cibleAttendue: cibleAttendueSchema,
  ...indicateurMetadonneesSchema.partial().shape,
  referentiels: z
    .array(configurationIndicateurReferentielSchema)
    .describe(
      'Liste complète des référentiels configurés pour cet indicateur (replace-all à chaque PUT). ' +
        'Tableau vide pour aucun référentiel. Doublons silencieusement dédupliqués sur `id` ; ' +
        "en cas de fonctions différentes, la dernière occurrence l'emporte.",
    ),
  responsables: z
    .array(z.string().uuid())
    .optional()
    .describe(
      'UUIDs des utilisateurs responsables (replace-all quand présent). ' +
        'Champ optionnel : absent = inchangé ; `[]` = aucun responsable. Doublons dédupliqués.',
    ),
  axes: z
    .array(declarationAxeIndicateurSchema)
    .refine((axes) => new Set(axes.map((axe) => axe.id)).size === axes.length, {
      message: 'Un axe ne peut être déclaré qu’une fois.',
    })
    .optional()
    .describe(
      'Liste complète des axes de l’indicateur (replace-all quand présent). La position donne l’ordre de déclaration. Champ optionnel : absent = inchangé ; `[]` = aucun axe. Ajouter ou retirer un axe est refusé (409) si l’indicateur a déjà des valeurs.',
    ),
})
export type UpsertIndicateurBody = z.infer<typeof upsertIndicateurBodySchema>
