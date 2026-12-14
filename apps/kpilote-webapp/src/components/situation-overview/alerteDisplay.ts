import { type AlerteIndicateur } from '@pilote/kpilote-shared/situation'
import { type LucideIcon, TriangleAlert } from 'lucide-react'

export type AlerteDisplay = {
  singular: string
  plural: string
  hint: string
  icon: LucideIcon
  iconClassName: string
}

export const ALERTE_DISPLAY: Record<AlerteIndicateur, AlerteDisplay> = {
  EVOLUTION_DEFAVORABLE: {
    singular: 'évolution défavorable',
    plural: 'évolutions défavorables',
    hint: 'Contraire au sens attendu',
    icon: TriangleAlert,
    iconClassName: 'bg-error-tinted text-error',
  },
}
