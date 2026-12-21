import { useState } from 'react'
import { z } from 'zod'

import { readUrlParam, writeUrlParam } from '@/client/lib/urlParam'
import { DEFAULT_STATS_WINDOW, STATS_WINDOWS, type StatsWindow } from '@/shared/stats'

const WINDOW_PARAM = 'window'

const windowSchema = z.enum(STATS_WINDOWS)

const readWindow = (): StatsWindow =>
  windowSchema.safeParse(readUrlParam(WINDOW_PARAM)).data ?? DEFAULT_STATS_WINDOW

/** Fenêtre des chiffres et du graphique, portée par l'URL (`?window=1h`). */
export const useStatsWindow = (): {
  timeWindow: StatsWindow
  setTimeWindow: (timeWindow: StatsWindow) => void
} => {
  const [timeWindow, setTimeWindowState] = useState(readWindow)

  const setTimeWindow = (nextWindow: StatsWindow): void => {
    const isDefault = nextWindow === DEFAULT_STATS_WINDOW
    writeUrlParam({ name: WINDOW_PARAM, value: isDefault ? undefined : nextWindow })
    setTimeWindowState(nextWindow)
  }

  return { timeWindow, setTimeWindow }
}
