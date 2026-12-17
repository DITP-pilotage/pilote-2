import { useState } from 'react'
import { z } from 'zod'

import { SOURCE_PATTERN } from '@/shared/limits'

const SOURCE_PARAM = 'source'

const sourceSchema = z.string().regex(SOURCE_PATTERN)

const readSource = (): string | undefined =>
  sourceSchema.safeParse(new URLSearchParams(window.location.search).get(SOURCE_PARAM)).data

const writeSource = (source: string | undefined): void => {
  const url = new URL(window.location.href)
  if (source === undefined) url.searchParams.delete(SOURCE_PARAM)
  else url.searchParams.set(SOURCE_PARAM, source)
  window.history.replaceState(null, '', url)
}

/** Filtre par source porté par l'URL (`?source=ppg`), pour qu'un lien garde le filtre. */
export const useSourceFilter = (): {
  source: string | undefined
  setSource: (source: string | undefined) => void
} => {
  const [source, setSourceState] = useState(readSource)

  const setSource = (nextSource: string | undefined): void => {
    writeSource(nextSource)
    setSourceState(nextSource)
  }

  return { source, setSource }
}
