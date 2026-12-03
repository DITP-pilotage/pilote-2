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
    valeur: 'text-[28px] leading-[34px]',
    unite: 'text-sm',
    date: 'text-[13px]',
    vide: 'leading-[34px]',
  },
  md: {
    valeur: 'text-2xl leading-[30px]',
    unite: 'text-[13px]',
    date: 'text-xs',
    vide: 'leading-[30px]',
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
      <span
        className={clsxm('font-bold tracking-[-0.01em] tabular-nums text-text', classes.valeur)}
      >
        {formatNumberFr(valeur.valeur)}
      </span>
      {unite?.abbreviation && (
        <span className={clsxm('text-text-muted', classes.unite)}>{unite.abbreviation}</span>
      )}
      <span className={clsxm('ml-auto tabular-nums text-text-subtle', classes.date)}>
        {formatMonthYearNumericFr(valeur.date)}
      </span>
    </p>
  )
}
