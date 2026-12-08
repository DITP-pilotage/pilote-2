import { useSuspenseQuery } from '@tanstack/react-query'

import { ProgressBar } from '@pilote/kpilote-ui/ProgressBar'
import { Text } from '@pilote/kpilote-ui/Typography'
import { formatNumberFr } from '@/lib/format'
import { collectionTauxProgressionQueryOptions } from '@/queries/collectionTauxProgression'

export function CollectionAvancementSkeleton() {
  return (
    <span
      className="flex animate-pulse flex-col gap-1"
      role="status"
      aria-label="Chargement de la progression de la collection"
    >
      <span className="h-[18px] w-20 rounded bg-border" />
      <span className="h-2 w-full rounded bg-border" />
    </span>
  )
}

export function CollectionAvancement({
  collectionId,
  individus,
}: {
  collectionId: string
  individus: ReadonlyArray<string> | undefined
}) {
  const { data } = useSuspenseQuery(
    collectionTauxProgressionQueryOptions({ individus, collectionId }),
  )

  if (data == null) return null
  const taux = data.tauxProgression
  // Sans taux, il manque une donnée à la collection : le bloc est masqué.
  if (taux == null) return null

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <Text variant="kicker" tone="muted" as="p">
          Progression
        </Text>
        <span className="text-sm font-bold tabular-nums text-text-muted">
          {formatNumberFr(taux)} %
        </span>
      </div>
      <ProgressBar
        value={taux}
        tone="neutral"
        label={`Progression de la collection : ${formatNumberFr(taux)} %`}
        className="mt-2"
      />
    </div>
  )
}
