import { type AlerteIndicateur } from '@pilote/kpilote-shared/situation'
import { type LucideIcon, TrendingDown } from 'lucide-react'

export type AlerteAffichage = {
  // Étiquette du filtre actif, sous le bloc.
  filterLabel: string
  singular: string
  plural: string
  hint: string
  icon: LucideIcon
  iconClassName: string
}

export const ALERTE_AFFICHAGE: Record<AlerteIndicateur, AlerteAffichage> = {
  EVOLUTION_DEFAVORABLE: {
    filterLabel: 'Évolutions défavorables',
    singular: 'évolution défavorable',
    plural: 'évolutions défavorables',
    hint: 'Dernière valeur contre la précédente, selon le sens attendu',
    icon: TrendingDown,
    iconClassName: 'bg-error-tinted text-error',
  },
}
