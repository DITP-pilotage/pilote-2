import { Hono } from 'hono'

export const app = new Hono()

app.get('/api/healthz', (context) => context.text('ok\n'))
