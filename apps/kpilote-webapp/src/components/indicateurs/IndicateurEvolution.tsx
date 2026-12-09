import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { IndicateurVariation } from '@/components/indicateurs/IndicateurVariation'
import { formatMonthYearNumericFr, formatNumberFr } from '@/lib/format'

// En regard de la valeur d'avancement : l'écart avec la valeur précédente, puis cette
// valeur et sa date. Chaque ligne n'existe que si elle a quelque chose à dire.
export function IndicateurEvolution({
  variation,
  previous,
  unite,
  sensSouhaite,
}: {
  variation: number | null
  previous: { valeur: number; date: string } | null
  unite: UniteIndicateurApiModel | null
  sensSouhaite: SensSouhaite
}) {
  return (
    <div className="text-ui text-text-muted sm:text-right">
      <p className="font-medium">Évolution</p>
      {variation !== null && (
        <p className="mt-1.5">
          <IndicateurVariation variation={variation} unite={unite} sensSouhaite={sensSouhaite} />
        </p>
      )}
      {previous && (
        <p className="mt-1">
          Valeur précédente : {formatNumberFr(previous.valeur, unite)} (
          {formatMonthYearNumericFr(previous.date)})
        </p>
      )}
    </div>
  )
}
