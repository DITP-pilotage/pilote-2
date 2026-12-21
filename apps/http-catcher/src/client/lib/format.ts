const COUNT_FORMAT = new Intl.NumberFormat('fr-FR')
const SHARE_FORMAT = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 })

const EMPTY_VALUE = '-'

/** Nombre entier à la française : `1 284`. */
export const formatCount = (value: number): string => COUNT_FORMAT.format(value)

/** Part d'un total en pourcentage entier, `-` quand le total est nul. */
export const formatShare = ({ part, total }: { part: number; total: number }): string =>
  total === 0 ? EMPTY_VALUE : SHARE_FORMAT.format(part / total)
