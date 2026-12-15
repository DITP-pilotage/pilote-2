import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'

import { AssistantProvider } from '@/assistant/display/AssistantProvider'
import { AssistantOverlay, AssistantSidePanel } from '@/assistant/display/AssistantSurfaces'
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
          {/* Opaque, fermé par un filet ombré : le contenu qui défile dessous ne transparaît
              pas. Sur mobile, l'en-tête collant reste bas, sans la devise. */}
          <header className="sticky top-0 z-30 h-14 border-b border-border bg-surface shadow-raised sm:h-app-header">
            <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-6 px-6 sm:px-8">
              <Link
                to="/"
                className="flex shrink-0 items-center gap-3.5 transition-opacity hover:opacity-80 sm:gap-8"
                aria-label="Accueil KPILOTE"
              >
                <Marianne compact className="sm:hidden" />
                <Marianne className="hidden sm:inline-block" />
                <span className="hidden flex-col sm:flex">
                  <span className="text-brand font-bold text-text">KPILOTE</span>
                  <span className="hidden text-sm text-text-muted lg:block">
                    Piloter l&apos;action publique par les résultats
                  </span>
                </span>
              </Link>

              <HeaderNav auth={auth} />
            </div>
          </header>

          <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-6 pb-10 pt-5 sm:px-8">
            <Outlet />
          </main>

          <footer className="border-t-2 border-primary bg-surface">
            <div className="mx-auto max-w-7xl px-6 py-10 sm:px-10">
              <div className="flex flex-col gap-8 pb-8 sm:flex-row sm:gap-12">
                <Marianne className="shrink-0" />
                <div className="flex max-w-2xl flex-col gap-2 text-sm leading-relaxed text-text-muted">
                  <p>
                    KPILOTE - Le produit numérique de l’État pour suivre et piloter vos indicateurs.
                  </p>
                  <p>
                    Produit développé et mis à disposition par la Direction interministérielle de la
                    transformation publique.
                  </p>
                </div>
              </div>

              <div className="border-t border-border pt-6">
                <ul className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-text-muted">
                  <li>
                    <Link to="/accessibilite" className="transition-colors hover:text-primary">
                      Accessibilité : non conforme
                    </Link>
                  </li>
                  <li>
                    <Link to="/mentions-legales" className="transition-colors hover:text-primary">
                      Mentions légales
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/donnees-personnelles"
                      className="transition-colors hover:text-primary"
                    >
                      Données personnelles et cookies
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/centre-aide"
                      search={{ article: undefined }}
                      className="transition-colors hover:text-primary"
                    >
                      Centre d’aide
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </footer>

          {import.meta.env.DEV && <TanStackRouterDevtools position="bottom-left" />}
        </div>
        <AssistantSidePanel />
      </div>
      <AssistantOverlay />
    </AssistantProvider>
  )
}
