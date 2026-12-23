import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from '@/client/components/App'
import '@/index.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Élément #root introuvable')

// Pas de nouvel essai : une base éteinte doit s'afficher tout de suite, pas après trois échecs.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
