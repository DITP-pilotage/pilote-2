import { useQuery } from '@tanstack/react-query'

import { sourcesQueryOptions } from '@/client/queries/requests'

const ALL_SOURCES = ''

// Une source lue dans l'URL peut ne plus avoir de requêtes : elle reste proposée, sinon le
// sélecteur afficherait un autre choix que le filtre appliqué.
const withSelected = ({
  sources,
  source,
}: {
  sources: string[]
  source: string | undefined
}): string[] => {
  if (source === undefined) return sources
  if (sources.includes(source)) return sources
  return [...sources, source].toSorted()
}

export function SourceFilter({
  source,
  onChange,
}: {
  source: string | undefined
  onChange: (source: string | undefined) => void
}) {
  const { data } = useQuery(sourcesQueryOptions())
  const sources = withSelected({ sources: data ?? [], source })

  return (
    <label className="flex items-center gap-2 text-ui">
      <span className="text-text-muted">Source</span>
      <select
        className="rounded border border-secondary-border bg-secondary px-2 py-1"
        value={source ?? ALL_SOURCES}
        onChange={(event) => {
          const selected = event.target.value
          onChange(selected === ALL_SOURCES ? undefined : selected)
        }}
      >
        <option value={ALL_SOURCES}>Toutes les sources</option>
        {sources.map((knownSource) => (
          <option key={knownSource} value={knownSource}>
            {knownSource}
          </option>
        ))}
      </select>
    </label>
  )
}
