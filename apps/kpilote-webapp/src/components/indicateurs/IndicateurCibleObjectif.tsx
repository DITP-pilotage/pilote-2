import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { type Cible } from '@/components/indicateurs/cible'
import { formatMonthYearNumericFr, formatNumberFr } from '@/lib/format'

export function IndicateurCibleObjectif({
  cible,
  unite,
}: {
  cible: Cible
  unite: UniteIndicateurApiModel | null
}) {
  return (
    <p className="mt-1.5 text-right text-xs text-text-subtle">
      Objectif : {formatNumberFr(cible.valeurCible, unite)} au{' '}
      {formatMonthYearNumericFr(cible.dateCible)}
    </p>
  )
}
