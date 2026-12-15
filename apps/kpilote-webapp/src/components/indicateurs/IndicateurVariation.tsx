import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { clsxm } from '@/lib/clsxm'
import { formatDifferenceFr, INTERPRETATION_LABEL_FR } from '@/lib/format'
import { describeVariation, TEXT_CLASS_BY_INTERPRETATION } from '@/lib/variation'

// L'écart avec la valeur précédente, coloré selon le sens souhaité. La lecture
// (« favorable », « défavorable ») n'est pas affichée (PIL-2158) : elle reste écrite pour
// les lecteurs d'écran, que la couleur n'atteint pas.
// Brique commune à la synthèse de la fiche et à la carte du tableau de bord.
export function IndicateurVariation({
  variation,
  unite,
  sensSouhaite,
}: {
  variation: number
  unite: UniteIndicateurApiModel | null
  sensSouhaite: SensSouhaite
}) {
  const { arrow, label, interpretation } = describeVariation({ variation, sensSouhaite })
  const interpretationLabel = INTERPRETATION_LABEL_FR[interpretation]
  return (
    <>
      <span
        className={clsxm('font-medium tabular-nums', TEXT_CLASS_BY_INTERPRETATION[interpretation])}
      >
        <span aria-hidden="true">{arrow}</span> {formatDifferenceFr(variation, unite)}
      </span>{' '}
      {/* Une variation nulle n'a pas de lecture favorable ou non : on dit son sens. */}
      {interpretationLabel ? <span className="sr-only">{interpretationLabel}</span> : label}
    </>
  )
}
