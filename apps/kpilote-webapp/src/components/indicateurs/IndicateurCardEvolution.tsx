import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { IndicateurVariation } from '@/components/indicateurs/IndicateurVariation'
import { SectionLabel } from '@/components/indicateurs/SectionLabel'
import { formatMonthYearNumericFr, formatNumberFr } from '@/lib/format'

// Section « Évolution » de la carte : l'écart avec la valeur précédente, puis cette
// valeur et sa date, sans l'unité : elle est écrite juste au-dessus. Sans l'un ni
// l'autre, la section disparaît avec son titre.
export function IndicateurCardEvolution({
  variation,
  precedente,
  unite,
  sensSouhaite,
}: {
  variation: number | null
  precedente: { valeur: number; date: string } | null
  unite: UniteIndicateurApiModel | null
  sensSouhaite: SensSouhaite
}) {
  if (variation === null && precedente === null) return null
  return (
    <div className="mt-3">
      <SectionLabel>Évolution</SectionLabel>
      {variation !== null && (
        <p className="mt-1 text-ui text-text-muted">
          <IndicateurVariation variation={variation} unite={unite} sensSouhaite={sensSouhaite} />
        </p>
      )}
      {precedente && (
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2.5 text-sm">
          <span className="font-medium text-text-muted">Valeur précédente</span>
          <span className="font-bold tabular-nums text-text">
            {formatNumberFr(precedente.valeur)}
          </span>
          <span className="text-xs tabular-nums text-text-muted">
            {formatMonthYearNumericFr(precedente.date)}
          </span>
        </p>
      )}
    </div>
  )
}
