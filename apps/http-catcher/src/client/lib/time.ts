const TIME_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/** Heure locale `HH:mm:ss` d'un horodatage ISO. */
export const formatTime = (isoDate: string): string => TIME_FORMAT.format(new Date(isoDate))
