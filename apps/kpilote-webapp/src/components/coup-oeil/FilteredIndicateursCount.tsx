import { type CountIndicateurSituationsQuery } from '@pilote/kpilote-shared/indicateur'
import { pluralize } from '@pilote/kpilote-shared/texte'
import { useSuspenseQuery } from '@tanstack/react-query'

import { indicateurSituationCountsQueryOptions } from '@/queries/indicateurs'

// Une liste filtrée ne contient que des indicateurs lisibles : on la rapporte à
// leur nombre, celui du bloc « En un coup d'œil ».
export function FilteredIndicateursCount({
  count,
  query,
}: {
  count: number
  query: CountIndicateurSituationsQuery
}) {
  const { data: counts } = useSuspenseQuery(indicateurSituationCountsQueryOptions(query))
  return (
    <>
      {count} {pluralize({ count, singular: 'indicateur', plural: 'indicateurs' })} sur{' '}
      {counts.total}
    </>
  )
}
