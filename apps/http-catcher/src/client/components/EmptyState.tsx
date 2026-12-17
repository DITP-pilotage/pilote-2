const EXAMPLE_SOURCE = 'ppg'

export function EmptyState({ source }: { source: string | undefined }) {
  const { origin } = window.location

  return (
    <div className="rounded border border-border bg-surface-raised p-6 text-sm">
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
