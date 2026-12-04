import { type SensSouhaite } from '@pilote/kpilote-shared/indicateur'
import { describe, expect, it } from 'vitest'

import { formatBucket, parseBucket } from '@/framework/bucket'
import { Decimal } from '@/framework/decimal'
import {
  resolveTauxProgression,
  type TauxProgressionPoint,
} from '@/valeurAvancement/resolveTauxProgression'

const INDIVIDU_ID = 'individu-1'
const DATE_VALEUR_INITIALE = '2024-01-01'
const DATE_VALEUR = '2024-06-01'
const DATE_CIBLE = '2024-12-01'

type Objectif = { dateCible: string; valeurCible: number }

const resolvePoints = ({
  sensSouhaite,
  valeurs,
  objectifs,
  valeurInitiale = null,
}: {
  sensSouhaite: SensSouhaite
  valeurs: ReadonlyArray<{ date: string; valeur: number }>
  objectifs: ReadonlyArray<Objectif>
  valeurInitiale?: number | null
}): TauxProgressionPoint[] =>
  resolveTauxProgression({
    sensSouhaite,
    valeurs: valeurs.map(({ date, valeur }) => ({
      individuId: INDIVIDU_ID,
      individuPublicId: 'IND-1',
      date: parseBucket(date),
      valeur: new Decimal(valeur),
    })),
    objectifsByIndividu: new Map([
      [
        INDIVIDU_ID,
        objectifs.map(({ dateCible, valeurCible }) => ({
          dateCible: parseBucket(dateCible),
          valeurCible: new Decimal(valeurCible),
        })),
      ],
    ]),
    valeurInitialeByIndividu:
      valeurInitiale === null
        ? new Map()
        : new Map([
            [
              INDIVIDU_ID,
              { valeur: new Decimal(valeurInitiale), date: parseBucket(DATE_VALEUR_INITIALE) },
            ],
          ]),
  })

const tauxOf = ({
  sensSouhaite,
  valeurInitiale,
  valeur,
  valeurCible,
}: {
  sensSouhaite: SensSouhaite
  valeurInitiale: number | null
  valeur: number
  valeurCible: number
}): number | null | undefined =>
  resolvePoints({
    sensSouhaite,
    valeurInitiale,
    valeurs: [{ date: DATE_VALEUR, valeur }],
    objectifs: [{ dateCible: DATE_CIBLE, valeurCible }],
  })[0]?.tauxProgression

const tauxBaisse = (params: {
  valeurInitiale: number
  valeur: number
  valeurCible: number
}): number | null | undefined => tauxOf({ sensSouhaite: 'BAISSE', ...params })

describe.concurrent('resolveTauxProgression', () => {
  describe('indicateur à la baisse', () => {
    it('mesure le chemin parcouru de la valeur initiale vers la cible', () => {
      expect(tauxBaisse({ valeurInitiale: 100, valeur: 60, valeurCible: 0 })).toBe(40)
    })

    it('part de plus loin quand la valeur initiale est plus haute', () => {
      expect(tauxBaisse({ valeurInitiale: 120, valeur: 60, valeurCible: 0 })).toBe(50)
    })

    it('vaut 0 % pour la valeur initiale elle-même', () => {
      expect(tauxBaisse({ valeurInitiale: 100, valeur: 100, valeurCible: 0 })).toBe(0)
    })

    it('reste à 0 % quand la valeur dépasse la valeur initiale', () => {
      expect(tauxBaisse({ valeurInitiale: 100, valeur: 130, valeurCible: 0 })).toBe(0)
    })

    it('plafonne à 100 % quand la valeur passe sous la cible', () => {
      expect(tauxBaisse({ valeurInitiale: 100, valeur: 10, valeurCible: 20 })).toBe(100)
    })

    it('tronque à deux décimales au lieu d’arrondir', () => {
      expect(tauxBaisse({ valeurInitiale: 3, valeur: 2, valeurCible: 0 })).toBe(33.33)
    })

    it('n’affiche pas 100 % tant que la cible n’est pas atteinte', () => {
      expect(tauxBaisse({ valeurInitiale: 100, valeur: 20.001, valeurCible: 20 })).toBe(99.99)
    })

    it('ne calcule pas de taux quand la cible égale la valeur initiale', () => {
      expect(tauxBaisse({ valeurInitiale: 100, valeur: 60, valeurCible: 100 })).toBeNull()
    })

    it('ne calcule pas de taux quand la cible dépasse la valeur initiale', () => {
      expect(tauxBaisse({ valeurInitiale: 100, valeur: 60, valeurCible: 120 })).toBeNull()
    })

    it('accepte une valeur initiale à 0 et une cible négative', () => {
      expect(tauxBaisse({ valeurInitiale: 0, valeur: -5, valeurCible: -10 })).toBe(50)
    })

    it('ne calcule pas de taux sans valeur initiale', () => {
      expect(
        tauxOf({ sensSouhaite: 'BAISSE', valeurInitiale: null, valeur: 60, valeurCible: 0 }),
      ).toBeNull()
    })

    it('lit la règle point par point, selon la cible applicable', () => {
      const points = resolvePoints({
        sensSouhaite: 'BAISSE',
        valeurInitiale: 100,
        valeurs: [
          { date: '2024-03-01', valeur: 80 },
          { date: '2024-09-01', valeur: 70 },
        ],
        objectifs: [
          { dateCible: '2024-06-01', valeurCible: 50 },
          { dateCible: '2024-12-01', valeurCible: 150 },
        ],
      })

      expect(points.map((point) => point.tauxProgression)).toEqual([40, null])
    })

    it('porte la valeur initiale et sa date sur chaque point, même sans taux', () => {
      const points = resolvePoints({
        sensSouhaite: 'BAISSE',
        valeurInitiale: 100,
        valeurs: [
          { date: '2024-03-01', valeur: 80 },
          { date: '2024-09-01', valeur: 70 },
        ],
        objectifs: [
          { dateCible: '2024-06-01', valeurCible: 50 },
          { dateCible: '2024-12-01', valeurCible: 150 },
        ],
      })

      expect(
        points.map((point) => ({
          valeurInitiale: point.valeurInitiale?.toNumber(),
          dateValeurInitiale: point.dateValeurInitiale && formatBucket(point.dateValeurInitiale),
        })),
      ).toEqual([
        { valeurInitiale: 100, dateValeurInitiale: DATE_VALEUR_INITIALE },
        { valeurInitiale: 100, dateValeurInitiale: DATE_VALEUR_INITIALE },
      ])
    })
  })

  describe('indicateur à la hausse', () => {
    it('rapporte la valeur à la cible, sans valeur initiale', () => {
      const [point] = resolvePoints({
        sensSouhaite: 'HAUSSE',
        valeurInitiale: 100,
        valeurs: [{ date: DATE_VALEUR, valeur: 50 }],
        objectifs: [{ dateCible: DATE_CIBLE, valeurCible: 200 }],
      })

      expect(point).toMatchObject({
        tauxProgression: 25,
        valeurInitiale: null,
        dateValeurInitiale: null,
      })
    })

    it('plafonne à 100 %', () => {
      expect(
        tauxOf({ sensSouhaite: 'HAUSSE', valeurInitiale: null, valeur: 300, valeurCible: 200 }),
      ).toBe(100)
    })

    it('ne calcule pas de taux pour une cible à 0', () => {
      expect(
        tauxOf({ sensSouhaite: 'HAUSSE', valeurInitiale: null, valeur: 50, valeurCible: 0 }),
      ).toBeNull()
    })
  })

  it('saute un individu sans objectif', () => {
    const points = resolveTauxProgression({
      sensSouhaite: 'HAUSSE',
      valeurs: [
        {
          individuId: INDIVIDU_ID,
          individuPublicId: 'IND-1',
          date: parseBucket(DATE_VALEUR),
          valeur: new Decimal(50),
        },
      ],
      objectifsByIndividu: new Map(),
      valeurInitialeByIndividu: new Map(),
    })

    expect(points).toEqual([])
  })
})
