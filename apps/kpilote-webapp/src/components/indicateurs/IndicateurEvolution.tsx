import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { CardSection } from '@pilote/kpilote-ui/CardSection'

import { IndicateurVariation } from '@/components/indicateurs/IndicateurVariation'
import { formatMonthYearNumericFr, formatNumberFr } from '@/lib/format'

// L'écart avec la valeur précédente, puis cette valeur et sa date. Brique commune à la
// carte et à la fiche. Chaque ligne n'existe que si elle a quelque chose à dire, et la
// rubrique disparaît quand il n'y a rien à comparer.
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
  if (variation === null && previous === null) return null
  return (
    <CardSection label="Évolution">
      {variation !== null && (
        <p className="text-ui text-text-muted">
          <IndicateurVariation variation={variation} unite={unite} sensSouhaite={sensSouhaite} />
        </p>
      )}
      {previous && (
        <p className="mt-0.5 text-xs text-text-subtle">
          Valeur précédente : {formatNumberFr(previous.valeur, unite)} (
          {formatMonthYearNumericFr(previous.date)})
        </p>
      )}
    </CardSection>
  )
}
