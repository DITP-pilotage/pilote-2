import {
  createBrowserAnalytics,
  type InactiveAnalyticsReason,
} from '@pilote/kpilote-shared/analytics/browser'
import type { AnalyticsConfig } from '@pilote/kpilote-shared/analytics/schema'

import { env } from '@/env'
import { isLocalhostUrl } from '@/lib/url'

const respectDoNotTrack = (): boolean =>
  typeof navigator !== 'undefined' &&
  (navigator.doNotTrack === '1' || navigator.doNotTrack === 'yes')

const config: AnalyticsConfig | null =
  env.matomoUrl && env.matomoSiteId
    ? {
        matomoUrl: env.matomoUrl,
        siteId: env.matomoSiteId,
        appUrl: window.location.origin,
        globalContext: {
          app_area: 'webapp',
        },
      }
    : null

// Au-delà, les envois retenus partent sans dimensions : l'analytics n'attend pas l'API.
export const DIMENSIONS_TIMEOUT_MS = 3000

const targetsLocalhost = env.matomoUrl !== undefined && isLocalhostUrl(env.matomoUrl)
// Un poste de développement n'émet que vers un outil local de capture (apps/http-catcher) : un
// .env de recette copié en local pointe vers le vrai Matomo et reste muet (ADR 0001, condition 3).
const canEmitFromThisBuild = import.meta.env.PROD || targetsLocalhost

export const analytics = createBrowserAnalytics({
  config,
  enabled: canEmitFromThisBuild && env.analyticsEnabled,
  doNotTrack: respectDoNotTrack(),
  waitForDimensions: { timeoutMs: DIMENSIONS_TIMEOUT_MS },
})

const describeInactive = (reason: InactiveAnalyticsReason): string => {
  switch (reason) {
    case 'not-configured':
      return 'VITE_MATOMO_URL ou VITE_MATOMO_SITE_ID est absente du build'
    case 'disabled':
      return canEmitFromThisBuild
        ? "VITE_ANALYTICS_ENABLED n'est pas à true dans le build"
        : 'build de développement, et VITE_MATOMO_URL ne pointe pas sur un hôte localhost'
    case 'do-not-track':
      return 'Do Not Track est actif dans le navigateur'
  }
}

// Les quatre garde-fous produisent tous le même émetteur muet. Sans cette ligne,
// « rien ne part » est indistinguable de « rien ne devait partir ».
console.info(
  analytics.status.active
    ? `[analytics] actif — ${env.matomoUrl} (site ${env.matomoSiteId})`
    : `[analytics] inactif — ${describeInactive(analytics.status.reason)}`,
)
