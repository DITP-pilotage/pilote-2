import { Temporal } from '@js-temporal/polyfill'
import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { type Interpretation } from '@pilote/kpilote-shared/interpretation'
import { DIFFERENCE_FR_FORMAT } from '@pilote/kpilote-shared/nombre'

// Défaut d'Intl : les nombres s'affichent avec au plus 3 décimales.
const numberFr = new Intl.NumberFormat('fr-FR')
// Même formateur que le signe affiché (`displayedDifferenceSign`) : le nombre écrit et
// sa lecture favorable ou défavorable ne peuvent pas diverger.
const differenceFr = DIFFERENCE_FR_FORMAT
const dateFr = new Intl.DateTimeFormat('fr-FR')
const heureFr = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })
const monthYearShortOptions = { month: 'short', year: '2-digit' } as const
const monthYearNumericOptions = { month: '2-digit', year: 'numeric' } as const

const toDate = (value: Date | string): Date => (typeof value === 'string' ? new Date(value) : value)

// Espace fine insécable (U+202F) entre la valeur et l'abréviation, conforme
// à la typographie fr-FR (`70 %`, `82 ans`).
const NBSP_FINE = '\u202F'

const formatAvecUnite = (
  format: Intl.NumberFormat,
  value: number,
  unite: UniteIndicateurApiModel | null,
): string =>
  unite?.abbreviation
    ? `${format.format(value)}${NBSP_FINE}${unite.abbreviation}`
    : format.format(value)

export const formatNumberFr = (
  value: number,
  unite: UniteIndicateurApiModel | null = null,
): string => formatAvecUnite(numberFr, value, unite)

// Différence signée (variation, écart à la médiane) : « + » devant une valeur positive.
export const formatDifferenceFr = (
  value: number,
  unite: UniteIndicateurApiModel | null = null,
): string => formatAvecUnite(differenceFr, value, unite)

// Titre suivi de l'unité des valeurs qu'il annonce : « Carte des valeurs (%) ». Une unité
// sans abréviation (un compte brut) ne s'écrit pas.
export const formatTitleWithUnite = ({
  title,
  unite,
}: {
  title: string
  unite: UniteIndicateurApiModel | null
}): string => (unite?.abbreviation ? `${title} (${unite.abbreviation})` : title)

// Lecture d'une différence selon le sens souhaité, à afficher à côté de sa couleur
// (RGAA 3.1) ; une différence neutre ne s'annote pas.
export const INTERPRETATION_LABEL_FR: Record<Interpretation, string | null> = {
  favorable: 'favorable',
  unfavorable: 'défavorable',
  neutral: null,
}

export const formatDateFr = (value: Date | string): string => dateFr.format(toDate(value))

// Une date de l'API (`YYYY-MM-DD`) se lit comme une date calendaire, sans fuseau. Passée
// par `Date`, elle devenait minuit UTC : affichée à l'heure de la Guadeloupe, le
// 1er décembre se lisait novembre.
const toPlainDate = (value: string | Temporal.PlainDate): Temporal.PlainDate =>
  typeof value === 'string' ? Temporal.PlainDate.from(value) : value

// Une date ISO `YYYY-MM-DD` lue telle qu'écrite (voir `toPlainDate`).
export const formatIsoDateFr = (iso: string): string =>
  Temporal.PlainDate.from(iso).toLocaleString('fr-FR')

// Jusqu'à 6 décimales, contre 3 pour `formatNumberFr` : une valeur importée se
// relit sans arrondi visible avant d'être enregistrée.
const numberFrFull = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 6 })

export const formatNumberFrFull = (value: number): string => numberFrFull.format(value)

export const formatDateTimeFr = (value: Date | string): string =>
  toDate(value).toLocaleString('fr-FR')

// "25/06/2026 à 10:48" — sans les secondes (inutiles pour un horodatage de saisie).
export const formatDateHeureFr = (value: Date | string): string => {
  const date = toDate(value)
  return `${dateFr.format(date)} à ${heureFr.format(date)}`
}

// "mars 25" : le libellé court d'un mois, pour un axe de graphique.
export const formatMonthYearShortFr = (value: string | Temporal.PlainDate): string =>
  toPlainDate(value).toLocaleString('fr-FR', monthYearShortOptions)

// "mars" — le mois seul, pour un axe où l'année n'est écrite que là où elle change.
export const formatMonthShortFr = (value: Temporal.PlainDate): string =>
  value.toLocaleString('fr-FR', { month: 'short' })

// "12/2026" : le mois d'une valeur ou d'une échéance.
export const formatMonthYearNumericFr = (value: string | Temporal.PlainDate): string =>
  toPlainDate(value).toLocaleString('fr-FR', monthYearNumericOptions)

const moisAnneeLongOptions = { month: 'long', year: 'numeric' } as const

// "décembre 2024" — entrée ISO YYYY-MM-DD (dates dérivées de l'indicateur).
export const formatMoisAnneeLongFr = (value: string): string =>
  Temporal.PlainDate.from(value).toLocaleString('fr-FR', moisAnneeLongOptions)

const percentFr = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 })

export const formatPercentFr = (value: number): string => percentFr.format(value)
