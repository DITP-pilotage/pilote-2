import { useSuspenseQuery } from '@tanstack/react-query'

import { ProgressBar } from '@pilote/kpilote-ui/ProgressBar'
import { Text } from '@pilote/kpilote-ui/Typography'
import { formatNumberFr } from '@/lib/format'
import { collectionTauxProgressionQueryOptions } from '@/queries/collectionTauxProgression'

export function CollectionAvancementSkeleton() {
  return (
    <span
      className="mt-3 flex animate-pulse flex-col gap-1.5"
      role="status"
      aria-label="Chargement de la progression de la collection"
    >
      <span className="h-[18px] w-20 rounded-sm bg-border" />
      <span className="h-1 w-full rounded-xs bg-border" />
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
  // Un manque de données masque le bloc ; un indicateur à la baisse n'est pas un
  // manque : on garde le bloc et on dit pourquoi il n'y a pas de taux.
  if (taux == null && data.raisonSansTaux !== 'INDICATEUR_A_LA_BAISSE') return null

  return (
    // Même ligne que la cible d'une carte d'indicateur : libellé gris, taux, trait fin.
    <div className="mt-3">
      <div className="flex items-baseline justify-between gap-3 text-[13px] leading-[18px]">
        <span className="text-text-muted">Progression</span>
        <span className="font-medium tabular-nums text-text">
          {taux == null ? '-' : `${formatNumberFr(taux)} %`}
        </span>
      </div>
      {taux == null ? (
        <Text tone="muted" className="mt-1 text-[13px] leading-[18px]">
          Non calculable : la collection contient un indicateur à la baisse
        </Text>
      ) : (
        <ProgressBar
          value={taux}
          tone="neutral"
          label={`Progression de la collection : ${formatNumberFr(taux)} %`}
          className="mt-1.5"
        />
      )}
    </div>
  )
}
