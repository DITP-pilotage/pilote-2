import { Button } from '@pilote/kpilote-ui/Button'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'

export function FilteredIndicateursEmptyState({ onClear }: { onClear: () => void }) {
  return (
    <EmptyState
      title="Aucun indicateur ne correspond à ces filtres."
      description={
        <Button variant="secondary" onClick={onClear}>
          Tout effacer
        </Button>
      }
    />
  )
}
