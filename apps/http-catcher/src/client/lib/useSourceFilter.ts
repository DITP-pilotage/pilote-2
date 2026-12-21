import { useState } from 'react'
import { z } from 'zod'

import { readUrlParam, writeUrlParam } from '@/client/lib/urlParam'
import { SOURCE_PATTERN } from '@/shared/limits'

const SOURCE_PARAM = 'source'

const sourceSchema = z.string().regex(SOURCE_PATTERN)

const readSource = (): string | undefined => sourceSchema.safeParse(readUrlParam(SOURCE_PARAM)).data

/** Filtre par source porté par l'URL (`?source=ppg`), pour qu'un lien garde le filtre. */
export const useSourceFilter = (): {
  source: string | undefined
  setSource: (source: string | undefined) => void
} => {
  const [source, setSourceState] = useState(readSource)

  const setSource = (nextSource: string | undefined): void => {
    writeUrlParam({ name: SOURCE_PARAM, value: nextSource })
    setSourceState(nextSource)
  }

  return { source, setSource }
}
