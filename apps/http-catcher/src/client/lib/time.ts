import type { TimeRange } from '@/client/lib/requestFilters'

const TIME_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

const MINUTE_FORMAT = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })

const SECONDS_PER_MINUTE = 60

/** Heure locale `HH:mm:ss` d'un horodatage ISO. */
export const formatTime = (isoDate: string): string => TIME_FORMAT.format(new Date(isoDate))

/** Heure de début d'une tranche : à la seconde tant que la tranche dure moins d'une minute. */
export const formatBucketTime = ({
  isoDate,
  bucketSeconds,
}: {
  isoDate: string
  bucketSeconds: number
}): string => {
  const format = bucketSeconds < SECONDS_PER_MINUTE ? TIME_FORMAT : MINUTE_FORMAT
  return format.format(new Date(isoDate))
}

export const bucketRangeOf = ({
  start,
  bucketSeconds,
}: {
  start: string
  bucketSeconds: number
}): TimeRange => ({
  from: start,
  to: new Date(new Date(start).getTime() + bucketSeconds * 1000).toISOString(),
})
