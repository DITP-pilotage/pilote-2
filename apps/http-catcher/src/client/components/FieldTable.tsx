import type { DetailField } from '@/client/lib/detailFields'

export function FieldTable({ title, fields }: { title: string; fields: DetailField[] }) {
  if (fields.length === 0) return null

  return (
    <section>
      <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-text-muted">{title}</h3>
      <table className="w-full border-collapse text-sm">
        <tbody>
          {fields.map((field, index) => (
            // Un paramètre peut être répété : le libellé seul ne suffit pas comme clé.
            <tr key={`${field.label}-${index}`} className="border-t border-border align-top">
              <th scope="row" className="w-56 py-1 pr-4 text-left font-medium text-text-muted">
                {field.label}
              </th>
              <td className="break-all py-1 font-mono">{field.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
