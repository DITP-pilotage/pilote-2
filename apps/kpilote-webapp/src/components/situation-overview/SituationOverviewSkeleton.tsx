import { ALERTES_INDICATEUR } from '@pilote/kpilote-shared/situation'

import { Heading } from '@pilote/kpilote-ui/Typography'
import { clsxm } from '@/lib/clsxm'

// Le bloc « En un coup d'œil » pendant le calcul des compteurs : même cadre, même titre
// et mêmes cartes que le bloc, pour que la liste en dessous ne bouge pas à son arrivée.
export function SituationOverviewSkeleton() {
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-surface-tinted px-5 pt-3.5 pb-5"
      role="status"
      aria-label="Chargement de la situation des indicateurs"
    >
      <div className="flex items-baseline justify-between gap-4">
        <Heading as="h2" size="eyebrow" tone="primary">
          En un coup d’œil
        </Heading>
        <span className="text-sm text-text-muted">Tout effacer</span>
      </div>
      <div className="grid animate-pulse gap-3 md:grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-2 rounded-md border border-border bg-surface px-5 pt-3.5 pb-4">
          <span className="h-5 w-36 rounded-sm bg-border" />
          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <span className="size-28 shrink-0 rounded-full border-10 border-border" />
            <span className="flex flex-wrap content-center gap-2">
              {CONFIANCE_TAG_WIDTHS.map((width) => (
                <span key={width} className={clsxm('h-6 rounded-full bg-border', width)} />
              ))}
            </span>
          </div>
        </div>
        {ALERTES_INDICATEUR.map((alerte) => (
          <div
            key={alerte}
            className="flex flex-col gap-2 rounded-md border border-border bg-surface px-4 pt-3.5 pb-4"
          >
            <span className="flex items-start justify-between gap-2">
              <span className="h-6 w-32 rounded-sm bg-border" />
              <span className="size-7 shrink-0 rounded-full bg-border" />
            </span>
            <span className="h-3 w-full rounded-sm bg-border" />
            <span className="h-3 w-3/4 rounded-sm bg-border" />
          </div>
        ))}
      </div>
      <span className="h-4 w-2/3 animate-pulse rounded-sm bg-border" />
    </section>
  )
}

// Largeurs des cinq étiquettes de niveau, à peu près celles de leurs libellés.
const CONFIANCE_TAG_WIDTHS = ['w-44', 'w-40', 'w-48', 'w-36', 'w-32'] as const
