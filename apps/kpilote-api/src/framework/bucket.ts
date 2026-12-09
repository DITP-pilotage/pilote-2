import { Temporal } from '@js-temporal/polyfill'

// Un "bucket" représente le 1er jour d'une période tronquée selon un `DateTrunc` : le
// jour lui-même, le lundi de la semaine, ou le 1er du mois, du trimestre ou de l'année.
// On utilise `Temporal.PlainDate` parce qu'il porte une date calendaire sans
// fuseau ni heure : impossible d'introduire un offset TZ qui ferait glisser
// le bucket d'un jour. La sérialisation ISO (`toString()`) produit `YYYY-MM-DD`,
// qui sert à la fois de clé de Map et de payload API.
export type Bucket = Temporal.PlainDate

export type BucketKey = string

export const parseBucket = (iso: string): Bucket => Temporal.PlainDate.from(iso)

export const formatBucket = (b: Bucket): BucketKey => b.toString()

export const compareBuckets = (a: Bucket, b: Bucket): number => Temporal.PlainDate.compare(a, b)
