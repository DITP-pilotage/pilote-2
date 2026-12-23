import type { CapturedRequestView, ContextEntry, MatomoDimension } from '@/shared/capturedRequest'

export type RequestDescription = { label: string; summary: string; tags: string[] }

const EMPTY_SUMMARY = '-'

const tagsOf = ({
  dimensions,
  context,
}: {
  dimensions: MatomoDimension[]
  context: ContextEntry[]
}): string[] => [
  ...dimensions.map((dimension) => `dim ${dimension.slot}=${dimension.value}`),
  ...context.map((entry) => `${entry.key}=${entry.value}`),
]

const pathOf = (url: string | null): string | null => {
  if (url === null) return null
  if (!URL.canParse(url)) return url
  return new URL(url).pathname
}

const joinParts = ({
  parts,
  separator,
}: {
  parts: Array<string | null>
  separator: string
}): string => {
  const present = parts.filter((part) => part !== null)
  return present.length === 0 ? EMPTY_SUMMARY : present.join(separator)
}

export const describeRequest = (view: CapturedRequestView): RequestDescription => {
  const { decoded } = view

  switch (decoded.kind) {
    case 'matomo-event':
      return {
        label: 'Matomo · événement',
        summary: joinParts({
          parts: [decoded.category, decoded.action, decoded.name],
          separator: ' / ',
        }),
        tags: tagsOf(decoded),
      }
    case 'matomo-page-view':
      return {
        label: 'Matomo · page vue',
        summary: joinParts({
          parts: [
            decoded.pageTitle === null ? null : `« ${decoded.pageTitle} »`,
            pathOf(decoded.url),
          ],
          separator: ' ',
        }),
        tags: tagsOf(decoded),
      }
    case 'raw':
      return { label: view.method, summary: view.path, tags: [] }
  }
}
