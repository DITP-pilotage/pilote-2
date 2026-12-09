import { plainDate } from './dates'

/** Formate un horodatage ISO en `JJ/MM/AAAA`, date de Paris. `null` → `-`. */
export const formatDate = (iso: string | null): string =>
  iso ? plainDate(iso).toLocaleString('fr-FR') : '-'
