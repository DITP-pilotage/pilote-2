import { FormulaBar } from '@pilote/kpilote-ui/FormulaBar'

import { CroisementExplanation } from '@/components/axes-croises/CroisementExplanation'
import { type AxeCroise, type CelluleCroisee, type CelluleIds } from '@/lib/axesCroises'

export function CroisementFormulaBar({
  axes,
  reference,
  cellule,
  resolve,
}: {
  axes: ReadonlyArray<AxeCroise>
  reference: string
  cellule: CelluleCroisee | null
  resolve: (ids: CelluleIds) => CelluleCroisee
}) {
  return (
    <FormulaBar reference={reference}>
      <CroisementExplanation axes={axes} cellule={cellule} resolve={resolve} />
    </FormulaBar>
  )
}
