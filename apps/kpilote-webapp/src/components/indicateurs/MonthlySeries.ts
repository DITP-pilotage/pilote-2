import type { TauxProgressionPointApiModel } from '@pilote/kpilote-shared/tauxProgression'
import type { ValeurDateApiModel } from '@pilote/kpilote-shared/valeurAvancement'
import { bucketOfDate, today } from '@pilote/kpilote-shared/dates'
import { Temporal } from '@js-temporal/polyfill'

export type Month = {
  // 1er du mois. `PlainDate` (sans heure ni fuseau) garantit qu'aucun offset
  // ne peut décaler le bucket ; aligné sur la sortie SQL (`date_trunc`) côté
  // kpilote-api qui produit aussi le 1er du bucket en ISO `YYYY-MM-DD`.
  bucket: Temporal.PlainDate
  key: string
}

export type MonthlySeries = {
  months: ReadonlyArray<Month>
  values: ReadonlyArray<number | null>
  valeursCible: ReadonlyArray<number | null>
  tauxProgression: ReadonlyArray<number | null>
  defaultWindow: { startIndex: number; endIndex: number }
}

// Ramène une saisie (jour quelconque) au 1er de son mois, la grille mensuelle des API
// et de l'axe X du graphique.
const parseMonth = (isoDate: string): Temporal.PlainDate =>
  bucketOfDate({ date: Temporal.PlainDate.from(isoDate), dateTrunc: 'month' })

const toMonth = (bucket: Temporal.PlainDate): Month => ({ bucket, key: bucket.toString() })

const compareMonths = (a: Temporal.PlainDate, b: Temporal.PlainDate): number =>
  Temporal.PlainDate.compare(a, b)

const earlier = (a: Temporal.PlainDate, b: Temporal.PlainDate): Temporal.PlainDate =>
  compareMonths(a, b) <= 0 ? a : b

// Un même mois peut contenir plusieurs valeurs ; on conserve celle dont la date
// d'origine est la plus récente dans le mois.
const latestValueByMonthKey = (valeurs: ReadonlyArray<ValeurDateApiModel>): Map<string, number> => {
  const latestDateByKey = new Map<string, string>()
  const valueByKey = new Map<string, number>()
  for (const { date, valeur } of valeurs) {
    const key = parseMonth(date).toString()
    const previous = latestDateByKey.get(key)
    if (!previous || date > previous) {
      latestDateByKey.set(key, date)
      valueByKey.set(key, valeur)
    }
  }
  return valueByKey
}

// Indexe les points de taux de progression par bucket mensuel pour permettre
// un alignement O(1) sur l'axe des mois.
const tauxByMonthKey = (
  tauxProgression: ReadonlyArray<TauxProgressionPointApiModel>,
): Map<string, TauxProgressionPointApiModel> => {
  const map = new Map<string, TauxProgressionPointApiModel>()
  for (const point of tauxProgression) {
    map.set(parseMonth(point.date).toString(), point)
  }
  return map
}

// Bornes temporelles de l'historique. `undefined` signifie « aucune valeur ».
const monthBounds = (
  valeurs: ReadonlyArray<ValeurDateApiModel>,
): {
  earliest: Temporal.PlainDate | undefined
  latest: Temporal.PlainDate | undefined
} => {
  let earliest: Temporal.PlainDate | undefined
  let latest: Temporal.PlainDate | undefined
  for (const { date } of valeurs) {
    const bucket = parseMonth(date)
    if (!earliest || compareMonths(bucket, earliest) < 0) earliest = bucket
    if (!latest || compareMonths(bucket, latest) > 0) latest = bucket
  }
  return { earliest, latest }
}

// Génère la séquence continue de mois entre deux bornes (incluses), pour que
// l'axe X reste régulier même si certains mois n'ont pas de valeur.
const enumerateMonths = ({
  start,
  end,
}: {
  start: Temporal.PlainDate
  end: Temporal.PlainDate
}): Month[] => {
  const months: Month[] = []
  let cursor = start
  while (compareMonths(cursor, end) <= 0) {
    months.push(toMonth(cursor))
    cursor = cursor.add({ months: 1 })
  }
  return months
}

const currentMonth = (): Temporal.PlainDate => bucketOfDate({ date: today(), dateTrunc: 'month' })

// Axe des mois consommé par le chart :
// - ancre = mois de la dernière valeur, ou mois courant à défaut ;
// - série = du plus ancien mois disponible (ou ancre−(windowSize−1) si pas
//   d'historique antérieur) jusqu'à l'ancre, sans trou ;
// - defaultWindow = derniers `windowSize` mois pour cadrer l'affichage initial,
//   le reste reste accessible via le slider ECharts.
const buildMonthAxis = ({
  valeurs,
  windowSize,
}: {
  valeurs: ReadonlyArray<ValeurDateApiModel>
  windowSize: number
}): Pick<MonthlySeries, 'months' | 'defaultWindow'> => {
  const { earliest, latest } = monthBounds(valeurs)
  const anchor = latest ?? currentMonth()
  const minStart = anchor.subtract({ months: windowSize - 1 })
  const start = earliest ? earlier(earliest, minStart) : minStart
  const months = enumerateMonths({ start, end: anchor })
  const lastIndex = months.length - 1
  return {
    months,
    defaultWindow: {
      startIndex: Math.max(0, lastIndex - (windowSize - 1)),
      endIndex: lastIndex,
    },
  }
}

const valuesOnMonths = ({
  months,
  valeurs,
}: {
  months: ReadonlyArray<Month>
  valeurs: ReadonlyArray<ValeurDateApiModel>
}): Array<number | null> => {
  const valueByKey = latestValueByMonthKey(valeurs)
  return months.map((month): number | null => valueByKey.get(month.key) ?? null)
}

// `valeursCible` et `tauxProgression` sont alignés sur le même axe X via le
// bucket mensuel, et restent `null` pour les mois sans objectif applicable.
export const buildMonthlySeries = ({
  valeurs,
  tauxProgression,
  windowSize,
}: {
  valeurs: ReadonlyArray<ValeurDateApiModel>
  tauxProgression: ReadonlyArray<TauxProgressionPointApiModel>
  windowSize: number
}): MonthlySeries => {
  const tauxByKey = tauxByMonthKey(tauxProgression)
  const { months, defaultWindow } = buildMonthAxis({ valeurs, windowSize })
  const valeursCible = months.map(
    (month): number | null => tauxByKey.get(month.key)?.valeurCible ?? null,
  )
  const taux = months.map(
    (month): number | null => tauxByKey.get(month.key)?.tauxProgression ?? null,
  )
  return {
    months,
    values: valuesOnMonths({ months, valeurs }),
    valeursCible,
    tauxProgression: taux,
    defaultWindow,
  }
}

export type MonthlyMultiSeries = Pick<MonthlySeries, 'months' | 'defaultWindow'> & {
  series: ReadonlyArray<{ key: string; name: string; values: ReadonlyArray<number | null> }>
}

// Plusieurs séries sur un même axe des mois, borné par l'ensemble de leurs valeurs.
// Une série sans valeur est écartée : elle n'apporterait qu'une entrée de légende vide.
export const buildMonthlyMultiSeries = ({
  series,
  windowSize,
}: {
  series: ReadonlyArray<{
    key: string
    name: string
    valeurs: ReadonlyArray<ValeurDateApiModel>
  }>
  windowSize: number
}): MonthlyMultiSeries => {
  const { months, defaultWindow } = buildMonthAxis({
    valeurs: series.flatMap((serie) => serie.valeurs),
    windowSize,
  })
  return {
    months,
    defaultWindow,
    series: series
      .filter((serie) => serie.valeurs.length > 0)
      .map((serie) => ({
        key: serie.key,
        name: serie.name,
        values: valuesOnMonths({ months, valeurs: serie.valeurs }),
      })),
  }
}
