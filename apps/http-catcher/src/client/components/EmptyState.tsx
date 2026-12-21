const EXAMPLE_SOURCE = 'ppg'

export function EmptyState({
  source,
  hasFilter,
}: {
  source: string | undefined
  /** Un filtre posé depuis un graphique : la liste est vide à cause de lui, pas faute d'envois. */
  hasFilter: boolean
}) {
  const { origin } = window.location

  if (hasFilter) {
    return (
      <div className="rounded border border-border bg-surface p-6 text-sm">
        <p className="font-bold">Aucune requête ne correspond aux filtres.</p>
        <p className="mt-2 text-text-muted">Retirez un filtre pour revoir toutes les requêtes.</p>
      </div>
    )
  }

  return (
    <div className="rounded border border-border bg-surface p-6 text-sm">
      <p className="font-bold">Aucune requête captée.</p>
      <p className="mt-2 text-text-muted">
        Pointez l’URL du service vers{' '}
        <code className="font-mono text-text">
          {origin}/in/{source ?? '<source>'}
        </code>
        , par exemple{' '}
        <code className="font-mono text-text">
          NEXT_PUBLIC_MATOMO_URL={origin}/in/{source ?? EXAMPLE_SOURCE}
        </code>
        , puis rechargez l’app.
      </p>
    </div>
  )
}
