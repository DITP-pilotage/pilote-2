import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { liveRequestsQueryOptions } from '@/client/queries/requests'
import { STATS_KEY } from '@/client/queries/stats'
import { type StatsWindow, WINDOW_SPEC } from '@/shared/stats'

// Une rafale (une page vue et son événement partent ensemble) ne déclenche qu'une lecture.
const ARRIVAL_DELAY_MS = 150
const MAX_SLIDE_MS = 10_000

/**
 * Relit les chiffres quand une requête arrive par le flux, et à intervalle régulier pour que la
 * fenêtre glisse même quand rien n'arrive. En pause, plus rien ne bouge.
 */
export const useStatsRefresh = ({
  timeWindow,
  isPaused,
}: {
  timeWindow: StatsWindow
  isPaused: boolean
}): void => {
  const queryClient = useQueryClient()
  const { data: live } = useQuery(liveRequestsQueryOptions())
  const newestId = live[0]?.id

  useEffect(() => {
    if (isPaused) return
    if (newestId === undefined) return

    const timer = setTimeout(() => {
      void queryClient.invalidateQueries({ queryKey: [STATS_KEY] })
    }, ARRIVAL_DELAY_MS)
    return () => clearTimeout(timer)
  }, [queryClient, isPaused, newestId])

  useEffect(() => {
    if (isPaused) return

    const slideMs = Math.min(WINDOW_SPEC[timeWindow].bucketSeconds * 1000, MAX_SLIDE_MS)
    const timer = setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: [STATS_KEY] })
    }, slideMs)
    return () => clearInterval(timer)
  }, [queryClient, isPaused, timeWindow])
}
