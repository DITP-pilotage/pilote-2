import type { CapturedRequestView } from '@/shared/capturedRequest'

type Listener = (view: CapturedRequestView) => void

export type Broadcaster = {
  /** Rend la fonction de désabonnement. */
  subscribe: (listener: Listener) => () => void
  publish: (view: CapturedRequestView) => void
}

// Un seul processus sert la réception et l'écran : un émetteur en mémoire suffit.
export const createBroadcaster = (): Broadcaster => {
  const listeners = new Set<Listener>()

  return {
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    publish: (view) => {
      for (const listener of listeners) listener(view)
    },
  }
}
