import { HONO_PATHS_EXCLUDE } from '@/server/honoPaths'

describe('HONO_PATHS_EXCLUDE', () => {
  it.each([
    '/in/ppg/matomo.php',
    '/in/ppg/app.js',
    '/in/ppg/pixel.png',
    '/in/ppg',
    '/api/requests',
    '/api/requests/stream',
  ])('laisse %s à Hono', (path) => {
    expect(HONO_PATHS_EXCLUDE.test(path)).toBe(false)
  })

  it.each([
    '/',
    '/index.html',
    '/src/main.tsx',
    '/@vite/client',
    '/inbox',
    '/apiary',
    '/node_modules/.vite/deps/react.js',
  ])('garde %s pour Vite', (path) => {
    expect(HONO_PATHS_EXCLUDE.test(path)).toBe(true)
  })
})
