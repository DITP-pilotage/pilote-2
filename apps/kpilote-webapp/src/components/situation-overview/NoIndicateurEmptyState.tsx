import { EmptyState } from '@pilote/kpilote-ui/EmptyState'

export function NoIndicateurEmptyState() {
  return (
    <EmptyState
      title="Vous n'avez encore accès à aucun indicateur KPILOTE."
      description="Vous pouvez vous rapprocher de votre référent KPILOTE ou du support."
    />
  )
}
