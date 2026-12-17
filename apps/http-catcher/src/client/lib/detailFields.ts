import type { ContextEntry, DecodedRequest, MatomoDimension } from '@/shared/capturedRequest'

export type DetailField = { label: string; value: string }

const EMPTY_VALUE = '-'

const field = ({ label, value }: { label: string; value: string | null }): DetailField => ({
  label,
  value: value ?? EMPTY_VALUE,
})

const dimensionFields = (dimensions: MatomoDimension[]): DetailField[] =>
  dimensions.map((dimension) => ({ label: `Dimension ${dimension.slot}`, value: dimension.value }))

const contextFields = ({
  context,
  prefix,
}: {
  context: ContextEntry[]
  prefix: string
}): DetailField[] =>
  context.map((entry) => ({ label: `${prefix} · ${entry.key}`, value: entry.value }))

export const decodedFieldsOf = (decoded: DecodedRequest): DetailField[] => {
  switch (decoded.kind) {
    case 'matomo-event':
      return [
        field({ label: 'Site', value: decoded.siteId }),
        field({ label: 'Catégorie', value: decoded.category }),
        field({ label: 'Action', value: decoded.action }),
        field({ label: 'Nom', value: decoded.name }),
        field({ label: 'Valeur', value: decoded.value }),
        field({ label: 'URL', value: decoded.url }),
        field({ label: 'Titre de page', value: decoded.pageTitle }),
        ...dimensionFields(decoded.dimensions),
        ...contextFields({ context: decoded.context, prefix: 'Contexte' }),
      ]
    case 'matomo-page-view':
      return [
        field({ label: 'Site', value: decoded.siteId }),
        field({ label: 'URL', value: decoded.url }),
        field({ label: 'Titre de page', value: decoded.pageTitle }),
        ...dimensionFields(decoded.dimensions),
        ...contextFields({ context: decoded.context, prefix: "Paramètre d'URL" }),
      ]
    case 'raw':
      return []
  }
}

export const queryParamsOf = (queryString: string): DetailField[] =>
  [...new URLSearchParams(queryString)].map(([label, value]) => ({ label, value }))

export const headerFieldsOf = (headers: Record<string, string>): DetailField[] =>
  Object.entries(headers)
    .map(([label, value]) => ({ label, value }))
    .toSorted((left, right) => left.label.localeCompare(right.label))
