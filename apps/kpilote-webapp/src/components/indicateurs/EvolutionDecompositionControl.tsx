import { Checkbox } from '@pilote/kpilote-ui/Checkbox'
import { FieldSelect } from '@pilote/kpilote-ui/FieldSelect'

import { type AxeWithModalites } from '@/lib/axes/selection'

const NO_DECOMPOSITION = ''

export function EvolutionDecompositionControl({
  axes,
  decomposer,
  onDecomposerChange,
  showEnsemble,
  onShowEnsembleChange,
}: {
  axes: ReadonlyArray<AxeWithModalites>
  /** Axe décomposé, ou `null`. */
  decomposer: AxeWithModalites | null
  onDecomposerChange: (axeId: string | undefined) => void
  showEnsemble: boolean
  onShowEnsembleChange: (showEnsemble: boolean) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-5">
      <FieldSelect
        inline
        label="Décomposer par"
        className="w-48"
        value={decomposer?.id ?? NO_DECOMPOSITION}
        onValueChange={(value) =>
          onDecomposerChange(value === NO_DECOMPOSITION ? undefined : value)
        }
        options={[
          { value: NO_DECOMPOSITION, label: 'Aucun axe' },
          ...axes.map((axe) => ({ value: axe.id, label: axe.nom })),
        ]}
      />
      {decomposer ? (
        <Checkbox
          checked={showEnsemble}
          onCheckedChange={onShowEnsembleChange}
          label="Afficher l'ensemble"
        />
      ) : null}
    </div>
  )
}
