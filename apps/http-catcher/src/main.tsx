import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/index.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Élément #root introuvable')

const queryClient = new QueryClient()

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <h1>Requêtes captées</h1>
    </QueryClientProvider>
  </StrictMode>,
)
