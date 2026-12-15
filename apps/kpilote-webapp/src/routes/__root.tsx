import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'

import { AssistantProvider } from '@/assistant/display/AssistantProvider'
import { AssistantOverlay, AssistantSidePanel } from '@/assistant/display/AssistantSurfaces'
import { AppFooter } from '@/components/AppFooter'
import { HeaderNav } from '@/components/HeaderNav'
import { Marianne } from '@pilote/kpilote-ui/Marianne'
import type { Auth } from '@/auth'

export type RouterContext = {
  queryClient: QueryClient
  auth: Auth
}

export const Route = createRootRouteWithContext<RouterContext>()({
  staticData: { title: null },
  component: RootComponent,
})

function RootComponent() {
  const { auth } = Route.useRouteContext()

  return (
    <AssistantProvider enabled={auth.isAuthenticated}>
      {/* Le panneau latéral de l'assistant prend sa place à droite de la page. */}
      <div className="flex min-h-screen bg-background text-text">
        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          {/* Opaque : le contenu qui défile dessous ne transparaît pas. Le bloc-marque est
              complet, devise comprise, et suivi du nom et de la baseline du service : c'est
              la composition imposée par le DSFR. */}
          <header className="sticky top-0 z-30 h-app-header border-b border-border bg-surface shadow-raised">
            <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-6 px-6 sm:px-8">
              <Link
                to="/"
                className="flex shrink-0 items-center gap-6 transition-opacity hover:opacity-80"
                aria-label="Accueil KPILOTE"
              >
                <Marianne />
                <span className="hidden flex-col sm:flex">
                  <span className="text-brand font-bold text-text">KPILOTE</span>
                  <span className="hidden text-sm text-text-muted xl:block">
                    Piloter l’action publique par les résultats
                  </span>
                </span>
              </Link>

              <HeaderNav auth={auth} />
            </div>
          </header>

          <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-6 pb-10 pt-5 sm:px-8">
            <Outlet />
          </main>

          <AppFooter />

          {import.meta.env.DEV && <TanStackRouterDevtools position="bottom-left" />}
        </div>
        <AssistantSidePanel />
      </div>
      <AssistantOverlay />
    </AssistantProvider>
  )
}
