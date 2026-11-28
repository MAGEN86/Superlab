import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { IncomingMessage } from 'node:http'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const readBody = (req: IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })

/**
 * `npm run dev` serves the safe AI server (api/gemini.ts) at /api/gemini too, so VITE_AI_PROVIDER=proxy
 * can be tried locally exactly like on Vercel. Key: GEMINI_API_KEY (falls back to VITE_GEMINI_API_KEY locally).
 */
function devApi(): Plugin {
  return {
    name: 'dev-safe-ai-server',
    configureServer(server) {
      server.middlewares.use('/api/gemini', async (req, res) => {
        try {
          const mod = await server.ssrLoadModule('/api/gemini.ts')
          const fileEnv = loadEnv(server.config.mode, process.cwd(), '')
          const env = { ...fileEnv, ...process.env, GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? fileEnv.GEMINI_API_KEY ?? fileEnv.VITE_GEMINI_API_KEY }
          const headers = new Headers()
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
          const body = req.method === 'POST' ? new Uint8Array(await readBody(req)) : undefined
          const request = new Request(`http://localhost${req.originalUrl ?? req.url}`, { method: req.method, headers, body })
          const response: Response = await mod.handleGeminiProxy(request, env)
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch {
          res.statusCode = 500
          res.end('{"error":"dev server error"}')
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Safety: a published site must never contain an API key (VITE_* values end up in the browser).
  if (process.env.VERCEL && (env.VITE_GEMINI_API_KEY || env.VITE_OPENAI_API_KEY)) {
    throw new Error('Remove VITE_GEMINI_API_KEY / VITE_OPENAI_API_KEY from Vercel – use GEMINI_API_KEY (server only) + VITE_AI_PROVIDER=proxy.')
  }
  return {
    plugins: [react(), tailwindcss(), devApi()],
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'api/_tests/**/*.test.ts'],
      passWithNoTests: true,
      // Never let a real .env.local key reach unit tests: no live API calls, no cost.
      env: {
        VITE_AI_PROVIDER: '',
        VITE_GEMINI_API_KEY: '',
        VITE_OPENAI_API_KEY: '',
      },
    },
  }
})
