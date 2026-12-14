import { type AlerteIndicateur } from '@pilote/kpilote-shared/situation'
import { type LucideIcon, TriangleAlert } from 'lucide-react'

export type AlerteDisplay = {
  singular: string
  plural: string
  icon: LucideIcon
  iconClassName: string
}

export const ALERTE_DISPLAY: Record<AlerteIndicateur, AlerteDisplay> = {
  EVOLUTION_DEFAVORABLE: {
    singular: 'évolution défavorable',
    plural: 'évolutions défavorables',
    icon: TriangleAlert,
    iconClassName: 'bg-error-tinted text-error',
  },
}
