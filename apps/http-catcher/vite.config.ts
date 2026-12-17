import { fileURLToPath, URL } from 'node:url'

import devServer from '@hono/vite-dev-server'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import { HONO_PATHS_EXCLUDE } from './src/server/honoPaths.ts'

// Pas de bloc `build` : le module ne tourne que par ce serveur de dev.
export default defineConfig({
  // Le CORS de `/in/*` est posé par Hono, requête par requête.
  server: { cors: false },
  plugins: [
    react(),
    tailwindcss(),
    devServer({
      entry: 'src/server/app.ts',
      export: 'app',
      exclude: [HONO_PATHS_EXCLUDE],
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
