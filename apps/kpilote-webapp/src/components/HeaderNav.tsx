import { useNavigate } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'

import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'

import { analytics } from '@/analytics/tracker'
import { useAssistantDisplay } from '@/assistant/display/AssistantProvider'
import { CommandPalette } from '@/components/command-palette/CommandPalette'
import { ContacterEquipe } from '@/components/ContacterEquipe'
import { RaccourciKbd } from '@/components/command-palette/RaccourciKbd'
import { UserMenu } from '@/components/UserMenu'
import { clsxm } from '@/lib/clsxm'
import { Button } from '@pilote/kpilote-ui/Button'
import { FIELD_CLASS_NAME } from '@pilote/kpilote-ui/fieldClassName'
import type { Auth } from '@/auth'

/**
 * Barre de navigation du header : recherche (⌘K / Ctrl+K) et menu utilisateur.
 * Regroupe toute la logique liée à la command palette et à l'état
 * d'authentification, pour garder le layout racine (`__root`) minimal.
 */
export function HeaderNav({ auth }: { auth: Auth }) {
  const navigate = useNavigate()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const assistant = useAssistantDisplay()
  const { registerPalette } = assistant

  // Maj+Tab dans l'assistant en vue modale ramène à la palette.
  useEffect(() => {
    registerPalette(() => setPaletteOpen(true))
    return () => registerPalette(null)
  }, [registerPalette])

  return (
    <>
      {/* La recherche et les liens sont deux zones de l'en-tête, réparties par son
          conteneur : la recherche au centre, les liens à droite. */}
      {auth.isAuthenticated ? (
        <button
          type="button"
          onClick={() => {
            analytics.trackEvent(analyticsEvents.commandPalette.open({ method: 'button' }))
            setPaletteOpen(true)
          }}
          aria-label="Ouvrir la recherche"
          className={clsxm(
            FIELD_CLASS_NAME,
            // Trait bleu : la recherche du DSFR (`fr-search-bar`) se distingue ainsi d'un champ.
            'flex h-control items-center gap-2 px-3 text-sm text-text-subtle shadow-field-search sm:w-100 sm:min-w-0',
          )}
        >
          <Search className="size-4 shrink-0" />
          <span className="hidden min-w-0 flex-1 truncate text-left sm:block">
            Rechercher un indicateur, une collection…
          </span>
          <RaccourciKbd className="hidden sm:inline-block" />
        </button>
      ) : null}

      <nav className="-mr-2 flex shrink-0 items-center gap-1">
        <ContacterEquipe />

        {auth.isAuthenticated && auth.user ? (
          <UserMenu
            user={auth.user}
            onLogout={() => {
              void auth.logout()
            }}
          />
        ) : (
          <Button type="button" className="mr-2" onClick={() => void navigate({ to: '/login' })}>
            Se connecter
          </Button>
        )}
      </nav>

      {auth.isAuthenticated ? (
        <Suspense fallback={null}>
          <CommandPalette
            open={paletteOpen}
            onOpenChange={setPaletteOpen}
            openAssistant={assistant.allowed ? assistant.open : undefined}
          />
        </Suspense>
      ) : null}
    </>
  )
}
