import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { clsxm } from '@/lib/clsxm'
import { formatDifferenceFr, INTERPRETATION_LABEL_FR } from '@/lib/format'
import { describeVariation, TEXT_CLASS_BY_INTERPRETATION } from '@/lib/variation'

// L'écart avec la valeur précédente : seul l'écart est coloré, et le mot qui le suit
// porte la même lecture sans la couleur (« favorable », « défavorable », « stable »).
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
  return (
    <>
      <span
        className={clsxm('font-medium tabular-nums', TEXT_CLASS_BY_INTERPRETATION[interpretation])}
      >
        <span aria-hidden="true">{arrow}</span> {formatDifferenceFr(variation, unite)}
      </span>{' '}
      {/* Une variation nulle n'a pas de lecture favorable ou non : on dit son sens. */}
      {INTERPRETATION_LABEL_FR[interpretation] ?? label}
    </>
  )
}
