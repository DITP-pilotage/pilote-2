import { type StatutCellule } from '@pilote/kpilote-shared/valeursCombinaison'

export const STATUT_CELL_CLASS: Record<StatutCellule, string> = {
  saisie: 'text-text',
  reportee: 'text-text-subtle italic',
  manquante: 'bg-warning-tinted/60 text-warning',
  absente: 'font-normal text-text-subtle',
  calculee: 'text-text',
}
