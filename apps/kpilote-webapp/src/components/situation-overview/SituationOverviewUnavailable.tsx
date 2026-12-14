import { Text } from '@pilote/kpilote-ui/Typography'

export function SituationOverviewUnavailable() {
  return (
    <div className="rounded-lg bg-surface-tinted p-5">
      <Text tone="muted">
        Les compteurs « En un coup d’œil » ne sont pas disponibles pour le moment.
      </Text>
    </div>
  )
}
