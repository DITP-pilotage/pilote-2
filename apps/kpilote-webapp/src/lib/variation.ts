import { type SensSouhaite } from '@pilote/kpilote-shared/indicateur'
import {
  type DirectionVariation,
  directionOfDifference,
  displayedDifferenceSign,
  type Interpretation,
  interpretDifference,
} from '@pilote/kpilote-shared/interpretation'

// Lecture selon le sens souhaité (PIL-1778) : vert favorable, rouge défavorable,
// noir neutre. Un mot porte la même information sans la couleur, parfois réservé aux
// lecteurs d'écran (`IndicateurVariation`).
export const TEXT_CLASS_BY_INTERPRETATION: Record<Interpretation, string> = {
  favorable: 'text-success',
  unfavorable: 'text-error',
  neutral: 'text-text',
}

const ARROW_BY_DIRECTION: Record<DirectionVariation, string> = {
  HAUSSE: '↑',
  BAISSE: '↓',
  STABLE: '→',
}

// En minuscules : le libellé suit un écart dans une phrase (« → 0 % stable »).
const LABEL_BY_DIRECTION: Record<DirectionVariation, string> = {
  HAUSSE: 'en hausse',
  BAISSE: 'en baisse',
  STABLE: 'stable',
}

export type VariationDisplay = {
  direction: DirectionVariation
  arrow: string
  label: string
  interpretation: Interpretation
}

// Flèche et sens décrivent le mouvement réel ; l'interprétation le lit selon le sens
// souhaité. Tous suivent le signe affiché : une variation lue « 0 » est stable.
export const describeVariation = ({
  variation,
  sensSouhaite,
}: {
  variation: number
  sensSouhaite: SensSouhaite
}): VariationDisplay => {
  const sign = displayedDifferenceSign(variation)
  const direction = directionOfDifference(sign)
  return {
    direction,
    arrow: ARROW_BY_DIRECTION[direction],
    label: LABEL_BY_DIRECTION[direction],
    interpretation: interpretDifference({ difference: sign, sensSouhaite }),
  }
}
