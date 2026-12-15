import { type CountIndicateurSituationsQuery } from '@pilote/kpilote-shared/indicateur'
import { pluralize } from '@pilote/kpilote-shared/texte'
import { ErrorBoundary } from '@pilote/kpilote-ui/ErrorBoundary'
import { Suspense } from 'react'

import { FilteredIndicateursCount } from '@/components/situation-overview/FilteredIndicateursCount'

// Sous le titre d'une liste filtrée : « N indicateurs sur M ». Sans compteurs (erreur
// de calcul), le nombre de la liste seul.
export function FilteredIndicateursDescription({
  count,
  query,
}: {
  count: number
  query: CountIndicateurSituationsQuery
}) {
  return (
    <ErrorBoundary
      fallback={
        <>
          {count} {pluralize({ count, singular: 'indicateur', plural: 'indicateurs' })}
        </>
      }
      resetKey={JSON.stringify(query)}
    >
      <Suspense fallback={null}>
        <FilteredIndicateursCount count={count} query={query} />
      </Suspense>
    </ErrorBoundary>
  )
}
