import { FieldTable } from '@/client/components/FieldTable'
import { decodedFieldsOf, headerFieldsOf, queryParamsOf } from '@/client/lib/detailFields'
import type { CapturedRequestView } from '@/shared/capturedRequest'

export function RequestDetail({ view }: { view: CapturedRequestView }) {
  return (
    <div className="flex flex-col gap-4 border-t border-border-subtle bg-surface-muted px-4 py-3">
      <FieldTable title="Lecture Matomo" fields={decodedFieldsOf(view.decoded)} />
      <FieldTable
        title="Requête"
        fields={[
          { label: 'Méthode', value: view.method },
          { label: 'Chemin', value: view.path },
        ]}
      />
      <FieldTable title="Paramètres" fields={queryParamsOf(view.queryString)} />
      <FieldTable title="En-têtes" fields={headerFieldsOf(view.headers)} />
      {view.body === null ? null : (
        <section>
          <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-text-muted">Corps</h3>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded border border-border bg-surface p-2 font-mono text-sm">
            {view.body}
          </pre>
          {view.bodyTruncated ? (
            <p className="mt-1 text-xs text-text-muted">Corps coupé à 1 Mo.</p>
          ) : null}
        </section>
      )}
    </div>
  )
}
