import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { clsxm } from '@/lib/clsxm'
import { formatMonthYearNumericFr, formatNumberFr } from '@/lib/format'

type IndicateurValeurSize = 'lg' | 'md'

// `lg` pour la synthèse de la fiche, `md` pour la carte du tableau de bord : la même
// brique, en version large et en version compacte.
const SIZE_CLASSES: Record<
  IndicateurValeurSize,
  { valeur: string; unite: string; date: string; vide: string }
> = {
  lg: {
    valeur: 'text-metric-lg',
    unite: 'text-sm',
    // Sous la valeur, sur sa propre ligne : en regard, la fiche écrit l'évolution.
    date: 'basis-full text-ui',
    vide: 'leading-8.5',
  },
  md: {
    valeur: 'text-metric',
    unite: 'text-ui',
    date: 'ml-auto text-xs',
    vide: 'leading-7.5',
  },
}

// La valeur d'avancement : le seul chiffre en grand d'une fiche ou d'une carte, en
// noir, avec son unité et sa date. Sans valeur, la brique le dit une fois et garde
// sa hauteur : les cartes voisines restent alignées.
export function IndicateurValeur({
  valeur,
  unite,
  size,
  className,
}: {
  valeur: { valeur: number; date: string } | null
  unite: UniteIndicateurApiModel | null
  size: IndicateurValeurSize
  className?: string
}) {
  const classes = SIZE_CLASSES[size]
  if (!valeur) {
    return (
      <p className={clsxm('text-sm text-text-subtle', classes.vide, className)}>Pas de valeur</p>
    )
  }
  return (
    <p className={clsxm('flex flex-wrap items-baseline gap-x-1.5', className)}>
      <span className={clsxm('tabular-nums text-text', classes.valeur)}>
        {formatNumberFr(valeur.valeur)}
      </span>
      {unite?.abbreviation && (
        <span className={clsxm('text-text-muted', classes.unite)}>{unite.abbreviation}</span>
      )}
      <span className={clsxm('tabular-nums text-text-subtle', classes.date)}>
        {formatMonthYearNumericFr(valeur.date)}
      </span>
    </p>
  )
}
