import { useClearRequests } from '@/client/mutations/clearRequests'

const confirmationOf = (source: string | undefined): string =>
  source === undefined
    ? 'Supprimer toutes les requêtes captées ?'
    : `Supprimer les requêtes de la source ${source} ?`

export function ClearButton({ source }: { source: string | undefined }) {
  const clearRequests = useClearRequests()

  return (
    <div className="flex items-center gap-2">
      {clearRequests.isError ? (
        <p role="alert" className="text-ui text-error">
          {clearRequests.error.message}
        </p>
      ) : null}
      <button
        type="button"
        className="rounded border border-error bg-surface px-3 py-1 text-ui font-medium text-error hover:bg-error-tinted disabled:opacity-50"
        disabled={clearRequests.isPending}
        onClick={() => {
          if (window.confirm(confirmationOf(source))) clearRequests.mutate({ source })
        }}
      >
        Vider
      </button>
    </div>
  )
}
