import { Button } from '@pilote/kpilote-ui/Button'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'

export function MesIndicateursEmptyState({
  isFiltered,
  onClear,
}: {
  isFiltered: boolean
  onClear: () => void
}) {
  if (isFiltered) {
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
  return (
    <EmptyState
      title="Vous n'avez encore accès à aucun indicateur KPILOTE."
      description="Vous pouvez vous rapprocher de votre référent KPILOTE ou du support."
    />
  )
}
