import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MeApiModel } from '@pilote/kpilote-shared/me'

import type { Auth } from '@/auth'
import { tokenStore } from '@/auth/tokenStore'
import { ImportModalProvider } from '@/components/import-valeurs/ImportModalProvider'
import { ToastProvider } from '@pilote/kpilote-ui/Toast'
import { routeTree } from '@/routeTree.gen'
import { buildIndicateursList } from '@/tests/factories/api'
import { apiUrl, server } from '@/tests/server'

const stubAuth = (user: MeApiModel | null): Auth => ({
  get isAuthenticated() {
    return user !== null
  },
  get user() {
    return user
  },
  bootstrap: vi.fn(() => Promise.resolve()),
  login: vi.fn(),
  logout: vi.fn(() => Promise.resolve()),
})

const renderAt = (initialPath: string, authImpl: Auth) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createRouter({
    routeTree,
    context: { queryClient, auth: authImpl },
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ImportModalProvider>
          <RouterProvider router={router} />
        </ImportModalProvider>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('routing', () => {
  beforeEach(() => {
    tokenStore.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("rend la page d'accueil", async () => {
    renderAt('/', stubAuth(null))
    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'Piloter vos indicateurs publics, simplement.',
        }),
      ).toBeInTheDocument()
    })
  })

  it("redirige vers /indicateurs si l'utilisateur est authentifié et accède à /", async () => {
    renderAt('/', stubAuth({ userId: 'sub-1', prenom: 'Admin', nom: 'DITP' }))
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: 'Mon tableau de bord' }),
      ).toBeInTheDocument()
    })
  })

  it('ne rend pas /indicateurs sans être authentifié (le beforeLoad bloque le rendu)', async () => {
    renderAt('/indicateurs', stubAuth(null))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole('heading', { level: 1, name: 'Mon tableau de bord' })).toBeNull()
  })

  it("permet d'accéder à /indicateurs après login", async () => {
    renderAt('/indicateurs', stubAuth({ userId: 'sub-1', prenom: 'Admin', nom: 'DITP' }))
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: 'Mon tableau de bord' }),
      ).toBeInTheDocument()
    })
  })

  it("n'affiche sur le tableau de bord que les indicateurs attribués à l'utilisateur", async () => {
    const requestedUrls: URL[] = []
    server.use(
      http.get(apiUrl('/indicateurs'), ({ request }) => {
        requestedUrls.push(new URL(request.url))
        return HttpResponse.json(buildIndicateursList())
      }),
    )

    renderAt('/indicateurs', stubAuth({ userId: 'sub-1', prenom: 'Admin', nom: 'DITP' }))

    await waitFor(() => {
      expect(
        screen.getByText("Vous n'avez encore accès à aucun indicateur KPILOTE."),
      ).toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { level: 2, name: 'Mes indicateurs' })).toBeInTheDocument()
    expect(requestedUrls.map((url) => url.searchParams.get('acces'))).toContain('attribue')
  })
})
