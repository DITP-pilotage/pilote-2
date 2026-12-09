import { type SensSouhaite } from '@pilote/kpilote-shared/indicateur'

import { type Bucket, compareBuckets } from '@/framework/bucket'
import { Decimal } from '@/framework/decimal'

export type ValeurBrute = {
  individuId: string
  individuPublicId: string
  date: Bucket
  valeur: Decimal
}

export type ObjectifBrut = {
  dateCible: Bucket
  valeurCible: Decimal
}

// Première valeur connue de l'individu : le point de départ d'un indicateur à la baisse.
export type ValeurInitiale = { valeur: Decimal; date: Bucket }

// Seul le taux à la baisse part de la valeur initiale : les lectures ne la
// chargent que pour lui.
export const needsValeurInitiale = (sensSouhaite: SensSouhaite): boolean =>
  sensSouhaite === 'BAISSE'

export type TauxProgressionPoint = {
  individuId: string
  individuPublicId: string
  date: Bucket
  valeur: Decimal
  valeurCible: Decimal
  dateCible: Bucket
  tauxProgression: number | null
  // null pour un indicateur à la hausse : son taux ne s'appuie pas dessus.
  valeurInitiale: Decimal | null
  dateValeurInitiale: Bucket | null
}

// objectifs doit être trié par dateCible ASC
// Objectif applicable = premier objectif dont la `dateCible` ≥ date de la
// valeur (l'objectif courant que la valeur cherche à atteindre). Le `>=` est
// volontaire : la bucketisation ramène valeur et `dateCible` au 1er du bucket,
// donc une valeur de juin 2024 et un objectif fixé au 30 juin 2024 finissent
// tous deux sur `2024-06-01` ; un `>` strict sauterait à l'objectif suivant et
// fausserait `tauxProgression` pour tout le bucket de l'échéance.
export const findObjectifApplicable = ({
  date,
  objectifs,
}: {
  date: Bucket
  objectifs: ReadonlyArray<ObjectifBrut>
}): ObjectifBrut | null => {
  if (objectifs.length === 0) return null
  return (
    objectifs.find((objectif) => compareBuckets(objectif.dateCible, date) >= 0) ??
    objectifs[objectifs.length - 1]!
  )
}

const ZERO = new Decimal(0)
const CENT = new Decimal(100)

// Tronqué (et non arrondi half-up) pour ne jamais afficher 100 % tant que la
// cible n'est pas atteinte : avec un half-up, 99,995 % remonterait à 100,00 et
// masquerait l'atteinte incomplète de l'objectif.
const toTaux = (taux: Decimal): number =>
  Decimal.min(CENT, taux).toDecimalPlaces(2, Decimal.ROUND_DOWN).toNumber()

const computeTauxHausse = ({
  valeur,
  valeurCible,
}: {
  valeur: Decimal
  valeurCible: Decimal
}): number | null => {
  if (valeurCible.isZero()) return null
  return toTaux(valeur.div(valeurCible).mul(CENT))
}

// À la baisse, le taux mesure le chemin parcouru de la valeur initiale vers la
// cible. Une cible au niveau de la valeur initiale ou au-dessus ne laisse aucun
// chemin à parcourir : pas de taux.
const computeTauxBaisse = ({
  valeur,
  valeurCible,
  valeurInitiale,
}: {
  valeur: Decimal
  valeurCible: Decimal
  valeurInitiale: Decimal | null
}): number | null => {
  if (valeurInitiale === null) return null
  if (valeurCible.greaterThanOrEqualTo(valeurInitiale)) return null
  const taux = valeur.minus(valeurInitiale).div(valeurCible.minus(valeurInitiale)).mul(CENT)
  // Une valeur repassée au-dessus de la valeur initiale n'a pas progressé.
  return toTaux(Decimal.max(ZERO, taux))
}

export const resolveTauxProgression = ({
  valeurs,
  objectifsByIndividu,
  sensSouhaite,
  valeurInitialeByIndividu,
}: {
  valeurs: ReadonlyArray<ValeurBrute>
  // valeurs dans chaque liste triées par dateCible ASC
  objectifsByIndividu: Map<string, ReadonlyArray<ObjectifBrut>>
  sensSouhaite: SensSouhaite
  // Par `individuId`. Lue seulement pour un indicateur à la baisse.
  valeurInitialeByIndividu: ReadonlyMap<string, ValeurInitiale>
}): TauxProgressionPoint[] => {
  const withValeurInitiale = needsValeurInitiale(sensSouhaite)
  const points: TauxProgressionPoint[] = []

  for (const valeur of valeurs) {
    const objectifs = objectifsByIndividu.get(valeur.individuId)
    if (!objectifs || objectifs.length === 0) continue

    const objectif = findObjectifApplicable({ date: valeur.date, objectifs })
    if (!objectif) continue

    const valeurInitiale = withValeurInitiale
      ? (valeurInitialeByIndividu.get(valeur.individuId) ?? null)
      : null
    const mesure = { valeur: valeur.valeur, valeurCible: objectif.valeurCible }

    points.push({
      individuId: valeur.individuId,
      individuPublicId: valeur.individuPublicId,
      date: valeur.date,
      valeur: valeur.valeur,
      valeurCible: objectif.valeurCible,
      dateCible: objectif.dateCible,
      // Sans taux, le point garde valeur et cible pour l'affichage.
      tauxProgression: withValeurInitiale
        ? computeTauxBaisse({ ...mesure, valeurInitiale: valeurInitiale?.valeur ?? null })
        : computeTauxHausse(mesure),
      valeurInitiale: valeurInitiale?.valeur ?? null,
      dateValeurInitiale: valeurInitiale?.date ?? null,
    })
  }

  return points
}
