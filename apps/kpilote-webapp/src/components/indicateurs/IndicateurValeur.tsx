import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { clsxm } from '@/lib/clsxm'
import { formatMonthYearNumericFr, formatNumberFr } from '@/lib/format'

type IndicateurValeurSize = 'lg' | 'md'

// `lg` pour la synthèse de la fiche, `md` pour la carte du tableau de bord : la même
// brique, en version large et en version compacte.
const SIZE_CLASSES: Record<IndicateurValeurSize, { valeur: string; unite: string; vide: string }> =
  {
    lg: {
      valeur: 'text-metric-lg',
      unite: 'text-sm',
      vide: 'leading-8.5',
    },
    md: {
      valeur: 'text-metric',
      unite: 'text-ui',
      vide: 'leading-7.5',
    },
  }

// La valeur d'avancement : le seul chiffre en grand d'une fiche ou d'une carte, en
// noir, avec son unité, puis sa date en dessous. Sans valeur, la brique le dit une fois.
export function IndicateurValeur({
  valeur,
  unite,
  size,
}: {
  valeur: { valeur: number; date: string } | null
  unite: UniteIndicateurApiModel | null
  size: IndicateurValeurSize
}) {
  const classes = SIZE_CLASSES[size]
  if (!valeur) {
    return <p className={clsxm('text-sm text-text-subtle', classes.vide)}>Pas de valeur</p>
  }
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-1.5">
        <span className={clsxm('tabular-nums text-text', classes.valeur)}>
          {formatNumberFr(valeur.valeur)}
        </span>
        {unite?.abbreviation && (
          <span className={clsxm('text-text-muted', classes.unite)}>{unite.abbreviation}</span>
        )}
      </p>
      <p className="mt-0.5 text-xs tabular-nums text-text-subtle">
        Valeur de {formatMonthYearNumericFr(valeur.date)}
      </p>
    </div>
  )
}
